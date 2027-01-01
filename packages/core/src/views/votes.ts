'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetHouseVotesByCongressAndSessionQuery } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useTrack, useTrackText, type FilterName } from '../analytics';
import { previousCongress, type NotYet } from '../newCongress';
import { allPages, toError, useAsync, useKeyedPool, useNow, useRefresh, useThrottled } from '../fetching';
import { currentCongress, congressFirstYear, ordinal, partyKey } from '../format';
import { useNavigator } from '../nav';
import type { VotesParams } from '../routeParams';
import { hasHouseVotes, voteHref, withParams } from '../routes';
import { senateApi, useAppDispatch, useDemoKey, useGetSenateVoteListQuery } from '../store';
import { houseShares, houseVoteRow, rowBill, senateVoteRow, shortDay, voteKey, voteListRow, voteOutcome, type BillRef, type RollCall, type VoteRow } from '../votes';

// /votes (params from parseVotesParams): House and Senate roll calls of one session side
// by side (#4 "Votes"). House rows come from the congress.gov house-vote list, which has no
// question or tally: each row's detail fills them in, 6 at a time, for the rows on screen
// (every row once "Map every vote" or the margin sort asks for them). Senate rows come
// whole from senate.gov's vote menu. Each row's words are voteListRow's; a bill vote's title
// takes one bill request per bill on the page. Demo mode skips these lookups. The web view is
// apps/web/components/views/VotesView.tsx.

export type { VotesParams } from '../routeParams';
export type HouseVoteItem = NonNullable<G.GetHouseVotesByCongressAndSessionApiResponse['houseRollCallVotes']>[number];
export type HouseVoteDetail = NonNullable<G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse['houseRollCallVote']>;
/** [Yes, No] by party. */
export type PartySplit = { D: [number, number]; R: [number, number] };

export const VOTES_PAGE = 50;
const sub0 = { subscribe: false } as const;

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** The words the web and native vote lists share. */
export const VOTES_TEXT = {
  chamberLabel: 'Show',
  chambers: [
    ['', 'All'],
    ['house', 'House'],
    ['senate', 'Senate'],
  ],
  filterLabel: 'Filter this page',
  noMatches: 'Nothing on this page matches. Try a shorter word.',
  matches: (n: number) => `${count(n, 'match', 'matches')} on this page`,
  mapText: 'Each circle is one vote, placed by how each party voted. Top right, both parties agreed.',
  mapNote: 'This loads one record per vote.',
  mapButton: 'Map every vote',
  mapProgress: (loaded: number, total: number) => `${loaded.toLocaleString()} of ${total.toLocaleString()} votes loaded`,
  failed: (n: number) => `${count(n, 'vote')} could not be loaded.`,
  retry: 'Try again',
  totalsFailed: 'Could not be loaded',
  totalsNeedKey: 'Needs an API key',
  source: 'House votes come from congress.gov, from the 115th Congress on. Senate votes come from senate.gov.',
} as const;

/** congress.gov has no House roll calls for an earlier Congress. */
export const HOUSE_VOTES_SINCE = 'House votes are available from the 115th Congress (2017) on.';

/** The intro and list heading, which follow the sort, and the chambers there are votes for. No intro
 *  for the House alone before there are any: the empty list says why. */
export function votesHeadings(sort: string, chamber = '', congress = currentCongress()) {
  const order = sort === 'margin' ? 'closest first' : 'newest first';
  const listHeading = sort === 'margin' ? 'Closest votes' : 'Latest votes';
  const every = (who: string) => `Every recorded vote in the ${who}, ${order}.`;
  if (chamber === 'senate' || hasHouseVotes(congress)) return { intro: every('House and Senate'), listHeading };
  return { intro: chamber === 'house' ? '' : `${every('Senate')} ${HOUSE_VOTES_SINCE}`, listHeading };
}

/** Whether any of the texts holds the page filter. */
export const matchesFilter = (filter: string, texts: string[]) => texts.join(' ').toLowerCase().includes(filter.trim().toLowerCase());

/** The "This year" frame: what is known of the session's votes. A value left out isn't known. */
export type ThisYear = { title: string; house?: number; senate?: number; latest?: string };

/** One loaded list's count and its newest date; `whole` is false when only a part of it was fetched. */
type ListFacts = { count: number; dates: string[]; whole: boolean } | undefined;

export function thisYear(year: number, now: number, chamber: string, house: ListFacts, senate: ListFacts): ThisYear {
  const thisOne = new Date(now).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' });
  const wanted = [chamber !== 'senate' && { list: house }, chamber !== 'house' && { list: senate }].filter((w) => !!w);
  // Latest only when every chamber shown is loaded whole.
  const latest = wanted.every((w) => w.list?.whole) ? wanted.flatMap((w) => w.list!.dates).reduce((a, b) => (b > a ? b : a), '') : '';
  return {
    title: String(year) === thisOne ? 'This year' : String(year),
    ...(chamber !== 'senate' && house ? { house: house.count } : {}),
    ...(chamber !== 'house' && senate ? { senate: senate.count } : {}),
    ...(latest ? { latest: shortDay(latest) } : {}),
  };
}

/** The pooled records of one Congress, keyed by voteKey (the pool's keys lead with the Congress). */
function ofCongress<D>(pooled: Map<string, D | null>, congress: number) {
  const prefix = `${congress}:`;
  return new Map([...pooled].filter(([k]) => k.startsWith(prefix)).map(([k, d]) => [k.slice(prefix.length), d]));
}

/** Loaded votes with no party split to draw (a quorum call): no dot, and not in the map's total. */
export function noSplitCount(houseDetails: Map<string, HouseVoteDetail | null>, houseKeys: string[], senateKeys: string[], splits: Map<string, PartySplit | null>) {
  const house = houseKeys.filter((k) => {
    const v = houseDetails.get(k);
    if (!v) return false;
    const { d, r } = houseShares(v.votePartyTotal);
    return d == null || r == null;
  });
  const senate = senateKeys.filter((k) => {
    const s = splits.get(k);
    return !!s && (!(s.D[0] + s.D[1]) || !(s.R[0] + s.R[1]));
  });
  return house.length + senate.length;
}

// Result filter, sort (newest first or closest margin; unknown tallies last) and the page.
export function arrangeVotes(rows: VoteRow[], result: string, sort: string, offset: number) {
  const filtered = result === 'passed' || result === 'failed' ? rows.filter((r) => voteOutcome(r.result) === result) : rows;
  const newest = (a: VoteRow, b: VoteRow) => b.date.localeCompare(a.date) || a.chamber.localeCompare(b.chamber) || b.roll - a.roll;
  const margin = (r: VoteRow) => (r.yes != null && r.no != null ? Math.abs(r.yes - r.no) : Infinity);
  const sorted = [...filtered].sort(sort === 'margin' ? (a, b) => margin(a) - margin(b) || newest(a, b) : newest);
  return { filtered, sorted, page: sorted.slice(offset, offset + VOTES_PAGE) };
}

// The dated rows with a known tally, oldest first: the margin chart's bars.
export const marginRows = (rows: VoteRow[]) =>
  rows.filter((r) => r.date && r.yes != null && r.no != null).sort((a, b) => a.date.localeCompare(b.date) || a.chamber.localeCompare(b.chamber) || a.roll - b.roll);

/** A roll call placed by the share of each party voting Yea (the party-line map). */
export type PartyLinePoint = {
  row: VoteRow;
  /** Share of voting Democrats / Republicans who voted Yea. */
  d: number;
  r: number;
  passed: boolean;
  href: string;
  /** [Yea, Nay] by party. */
  D: [number, number];
  R: [number, number];
};

// The party-line map's points: House roll calls from their details' party totals, Senate
// ones from their member lists' splits. Quorum calls and the like have no shares.
export function partyLinePoints(
  houseDetails: Map<string, HouseVoteDetail | null>,
  houseByKey: Map<string, HouseVoteItem>,
  senateRows: VoteRow[],
  senateSplits: Map<string, PartySplit | null>,
): PartyLinePoint[] {
  const out: PartyLinePoint[] = [];
  const share = ([y, n]: [number, number]) => (y + n ? y / (y + n) : null);
  for (const k of houseByKey.keys()) {
    const v = houseDetails.get(k);
    if (!v) continue;
    const { D, R, d, r } = houseShares(v.votePartyTotal);
    if (d == null || r == null) continue; // quorum calls etc.
    const row = houseVoteRow(houseByKey.get(k)!, v);
    out.push({
      row,
      d,
      r,
      passed: voteOutcome(row.result) !== 'failed',
      href: voteHref('House', row.congress, row.session, row.roll),
      D: [Number(D?.yeaTotal ?? 0), Number(D?.nayTotal ?? 0)],
      R: [Number(R?.yeaTotal ?? 0), Number(R?.nayTotal ?? 0)],
    });
  }
  for (const row of senateRows) {
    const s = senateSplits.get(voteKey(row));
    if (!s) continue;
    const d = share(s.D);
    const r = share(s.R);
    if (d == null || r == null) continue;
    out.push({ row, d, r, passed: voteOutcome(row.result) !== 'failed', href: voteHref('Senate', row.congress, row.session, row.roll), D: s.D, R: s.R });
  }
  return out;
}

export function useVotesView({ chamber, congress, session: sessionParam, result, sort, offset }: VotesParams) {
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const track = useTrack();
  const trackText = useTrackText('votes');
  const now = useNow();
  const [pageFilter, setPageFilter] = useState('');
  // Bumped to try the failed lookups again.
  const [attempt, retry] = useRefresh();
  const wantHouse = chamber !== 'senate' && hasHouseVotes(congress);
  // Only the House was asked for, from before there are any: nothing to list or chart.
  const noVotes = chamber === 'house' && !wantHouse;
  const wantSenate = chamber !== 'house';

  // Default session: the later one once its year has begun, unless it has no votes yet.
  const dflt = congress < currentCongress() || now >= Date.UTC(congressFirstYear(congress) + 1, 0, 3) ? 2 : 1;
  const probe = sessionParam === 0 && dflt === 2 && !noVotes;
  const senate2 = useGetSenateVoteListQuery({ congress, session: 2 }, { skip: !probe || !wantSenate });
  const house2 = useGetHouseVotesByCongressAndSessionQuery({ congress, session: 2, limit: 1 }, { skip: !probe || !wantHouse });
  const settled = (q: { isUninitialized: boolean; isFetching: boolean; data?: unknown; error?: unknown }) => q.isUninitialized || (!q.isFetching && (q.data || q.error));
  // A failed request isn't an empty session: the page stays on session 2 and says so.
  const s2Empty =
    probe && settled(senate2) && settled(house2) && !senate2.error && !house2.error && !senate2.data?.votes.length && !house2.data?.houseRollCallVotes?.length;
  const session = sessionParam || (s2Empty ? 1 : dflt);

  // "Map every vote" and "Load every House tally" hold for one Congress, session and chamber.
  const scope = `${congress}|${session}|${chamber}`;
  const [asked, setAsked] = useState({ scope, map: false, house: false });
  if (asked.scope !== scope) setAsked({ scope, map: false, house: false });
  const mapAll = asked.scope === scope && asked.map;
  const allHouse = asked.scope === scope && asked.house;

  const senate = useGetSenateVoteListQuery({ congress, session }, { skip: !wantSenate });
  // Pull to refresh (native): refetch the lists past the proxy's cache.
  const [refreshKey, bump] = useRefresh();
  const house = useAsync(
    async (signal) => {
      let pagination: { count?: number; next?: string } | undefined;
      const items = await allPages(
        async (o, l) => {
          const r = await dispatch(
            congressApi.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: session as 1 | 2, offset: o, limit: l }, { subscribe: false, forceRefetch: refreshKey > 0 }),
          ).unwrap();
          pagination = r.pagination;
          return r;
        },
        (r) => r.houseRollCallVotes,
        // The DEMO_KEY gets the newest page only: about 10 requests an hour.
        { maxPages: demoKey ? 1 : 6, signal },
      );
      const total = pagination?.count ?? items.length;
      return { items, total, truncated: !!pagination?.next || total > items.length };
    },
    [congress, session, demoKey],
    wantHouse,
    refreshKey,
  );
  const houseItems = useMemo(() => (house.data?.items || []) as HouseVoteItem[], [house.data]);
  const houseByKey = useMemo(
    () => new Map(houseItems.map((h) => [voteKey({ chamber: 'House', session: h.sessionNumber ?? session, roll: h.rollCallNumber ?? 0 }), h])),
    [houseItems, session],
  );

  // currentData: never another Congress's or session's list.
  const senateList = wantSenate ? senate.currentData : undefined;
  const senateRows = useMemo(() => (senateList?.votes || []).map((v) => senateVoteRow(congress, session, v)), [senateList, congress, session]);
  // Which House details to load: this page's rows (the page order doesn't need them), or
  // every row for the map and the margin sort.
  const wantAll = mapAll || allHouse || sort === 'margin';
  const houseKeys = useMemo(() => {
    if (!wantHouse) return [];
    if (wantAll) return [...houseByKey.keys()];
    const base = [...[...houseByKey.values()].map((h) => houseVoteRow(h)), ...(wantSenate ? senateRows : [])];
    return arrangeVotes(base, result, '', offset)
      .page.filter((r) => r.chamber === 'House')
      .map(voteKey);
  }, [wantHouse, wantSenate, wantAll, houseByKey, senateRows, result, offset]);
  const pooledDetails = useThrottled(
    useKeyedPool<HouseVoteDetail>(
      houseKeys.map((k) => `${congress}:${k}`),
      async (key) => {
        const h = houseByKey.get(key.slice(key.indexOf(':') + 1))!;
        const r = await dispatch(
          congressApi.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate(
            { congress, session: (h.sessionNumber ?? session) as 1 | 2, voteNumber: h.rollCallNumber ?? 0 },
            sub0,
          ),
        ).unwrap();
        if (!r.houseRollCallVote) throw new Error('No detail');
        return r.houseRollCallVote;
      },
      !demoKey,
      attempt,
    ),
  );
  const houseDetails = useMemo(() => ofCongress(pooledDetails, congress), [pooledDetails, congress]);
  const pooledSplits = useThrottled(
    useKeyedPool<PartySplit>(
      mapAll && !demoKey ? senateRows.map((r) => `${congress}:${voteKey(r)}`) : [],
      async (key) => {
        const roll = Number(key.split('-')[1]);
        const rc: RollCall = await dispatch(senateApi.endpoints.getSenateVote.initiate({ congress, session, roll }, sub0)).unwrap();
        const s: PartySplit = { D: [0, 0], R: [0, 0] };
        for (const m of rc.members) {
          const p = partyKey(m.party);
          if (p === 'I' || (m.vote !== 'Yes' && m.vote !== 'No')) continue;
          s[p][m.vote === 'Yes' ? 0 : 1]++;
        }
        return s;
      },
      !demoKey,
      attempt,
    ),
  );
  const senateSplits = useMemo(() => ofCongress(pooledSplits, congress), [pooledSplits, congress]);

  const rows = useMemo(() => {
    const out: VoteRow[] = [];
    if (wantHouse) for (const [k, h] of houseByKey) out.push(houseVoteRow(h, houseDetails.get(k)));
    if (wantSenate) out.push(...senateRows);
    return out;
  }, [wantHouse, wantSenate, houseByKey, houseDetails, senateRows]);

  const { filtered, sorted, page } = arrangeVotes(rows, result, sort, offset);
  const margins = useMemo(() => marginRows(arrangeVotes(rows, result, '', 0).filtered), [rows, result]);
  const points = useMemo(() => partyLinePoints(houseDetails, houseByKey, senateRows, senateSplits), [houseDetails, houseByKey, senateRows, senateSplits]);
  const mapping = mapAll && (senateRows.some((r) => !senateSplits.has(voteKey(r))) || [...houseByKey.keys()].some((k) => !houseDetails.has(k)));

  const base = { chamber, congress: congress === currentCongress() ? '' : congress, session: sessionParam || '', result, sort };
  const go = (o: Record<string, unknown>) => nav.push(withParams('/votes', { ...base, ...o }), { scroll: false });
  const pageHref = (o: number) => withParams('/votes', { ...base, offset: o || '' });
  // What the Result and Sort controls show: anything else in the address reads as the default.
  const shownResult = result === 'passed' || result === 'failed' ? result : '';
  const shownSort = sort === 'margin' ? 'margin' : '';
  // Send `filter` before the address changes, unless the control already shows the value.
  const choose = (name: FilterName, value: string, shown: string, o: Record<string, unknown>) => {
    if (value !== shown) track('filter', { list: 'votes', name });
    go(o);
  };

  const senateLoading = wantSenate && !senateList && !senate.error;
  const loading = (wantHouse && house.loading) || senateLoading;
  const errors = [
    wantHouse && house.error && `House roll calls: ${house.error.message}`,
    wantSenate && senate.error && `Senate roll calls: ${toError(senate.error).message}`,
  ].filter(Boolean) as string[];
  const houseTotal = wantHouse ? houseItems.length : 0;
  const houseLoaded = [...houseByKey.keys()].filter((k) => houseDetails.has(k)).length;

  const senateKeys = senateRows.map(voteKey);
  const failedCount =
    [...houseByKey.keys()].filter((k) => houseDetails.get(k) === null).length + senateKeys.filter((k) => senateSplits.get(k) === null).length;

  const frame = thisYear(
    congressFirstYear(congress) + session - 1,
    now,
    // Without House votes the frame is the Senate's, its latest date included.
    wantHouse || noVotes ? chamber : 'senate',
    house.data && { count: house.data.total, dates: houseItems.map((h) => String(h.startDate || '').slice(0, 10)), whole: !house.data.truncated },
    senateList && !senate.error ? { count: senateRows.length, dates: senateRows.map((r) => r.date), whole: true } : undefined,
  );

  // The bills' titles for this page's rows: one lookup per bill, none with the DEMO_KEY.
  const billKey = (b: BillRef) => `${congress}:${b.type}:${b.number}`;
  const titles = useThrottled(
    useKeyedPool<string>(
      loading || demoKey ? [] : [...new Set(page.flatMap((r) => (rowBill(r) ? [billKey(rowBill(r)!)] : [])))],
      async (key) => {
        const [, type, number] = key.split(':');
        const r = await dispatch(congressApi.endpoints.getBill.initiate({ congress, billType: type as BillRef['type'], billNumber: Number(number) }, sub0)).unwrap();
        if (!r.bill?.title) throw new Error('No title');
        return r.bill.title;
      },
      !demoKey,
      attempt,
    ),
  );
  const pendingHouse = (r: VoteRow) => r.chamber === 'House' && !r.question && !demoKey && !houseDetails.has(voteKey(r));
  const listRows = page.map((r) => {
    const bill = rowBill(r);
    const failed = r.chamber === 'House' && houseDetails.get(voteKey(r)) === null;
    return voteListRow(r, {
      billTitle: (bill && titles.get(billKey(bill))) || undefined,
      pending: pendingHouse(r),
      note: failed ? VOTES_TEXT.totalsFailed : r.chamber === 'House' && demoKey ? VOTES_TEXT.totalsNeedKey : undefined,
    });
  });
  const needle = pageFilter.trim();
  const items = needle ? listRows.filter((r) => matchesFilter(needle, [r.number, r.title, r.question, r.result])) : listRows;
  // Nothing to count over an empty or failed list: the list's own message says so.
  const countLine = loading || noVotes || !page.length
    ? ''
    : needle
      ? items.length
        ? VOTES_TEXT.matches(items.length)
        : VOTES_TEXT.noMatches
      : `Showing ${page.length.toLocaleString()} of ${count(sorted.length, shownResult ? 'matching vote' : 'vote')} in the ${ordinal(congress)} Congress, ${ordinal(session)} session`;

  // No roll call at all in this session of the current Congress: it, or the Congress, may
  // only just have begun.
  const nothingYet: NotYet | null =
    !loading && !errors.length && !rows.length && congress === currentCongress()
      ? {
          words: `No roll calls in the ${ordinal(session)} session of the ${ordinal(congress)} Congress yet.`,
          previous:
            session === 2
              ? { label: 'See the 1st session', href: withParams('/votes', { ...base, session: 1 }) }
              : previousCongress(congress, (c) => withParams('/votes', { ...base, congress: c, session: '' })),
        }
      : null;

  return {
    chamber,
    congress,
    session,
    notYet: nothingYet,
    result: shownResult,
    sort: shownSort,
    offset,
    pageSize: VOTES_PAGE,
    demoKey,
    eyebrow: `${ordinal(congress)} Congress · ${ordinal(session)} session`,
    loading,
    errors,
    rows,
    filtered,
    sorted,
    page,
    /** The page's rows as the list shows them, less those the page filter leaves out. */
    items,
    pageFilter,
    setPageFilter: (text: string) => {
      trackText(text);
      setPageFilter(text);
    },
    /** A result filter or a page filter is set (the chamber and the sort don't count). */
    isFiltered: !!shownResult || !!needle,
    countLine,
    ...votesHeadings(sort, chamber, congress),
    /** There can be no votes here (House only, before the 115th): no charts, `emptyText` says why. */
    noVotes,
    emptyText: noVotes ? HOUSE_VOTES_SINCE : errors.length ? 'No roll calls loaded.' : 'No roll calls match.',
    thisYear: frame,
    houseDetails,
    houseTotal,
    houseLoaded,
    /** A House row on this page still waiting for its detail. */
    pendingHouse,
    /** Every House tally is wanted (the map, the margin sort or "Load every House tally"). */
    wantAll,
    loadAllHouse: () => setAsked((a) => ({ ...a, house: true })),
    marginRows: margins,
    /** The chambers among the filtered rows (the margin chart's legend). */
    chambers: new Set(filtered.map((r) => r.chamber)),
    mapAll,
    mapEveryVote: () => setAsked((a) => ({ ...a, map: true })),
    /** Still loading party totals for the map. */
    mapping,
    points,
    /** The votes that can have a dot: all of them less those found to have no party split. */
    mapTotal: rows.length - noSplitCount(houseDetails, [...houseByKey.keys()], senateKeys, senateSplits),
    /** Votes whose detail or party split failed to load. */
    failedCount,
    retry,
    setChamber: (c: string) => choose('chamber', c, chamber, { chamber: c, offset: '' }),
    setSession: (s: string) => choose('session', s, String(session), { session: s, offset: '' }),
    setResult: (r: string) => choose('result', r, shownResult, { result: r, offset: '' }),
    setSort: (s: string) => choose('sort', s, shownSort, { sort: s, offset: '' }),
    pageHref,
    open: (r: VoteRow) => nav.push(voteHref(r.chamber, r.congress, r.session, r.roll)),
    openHref: (href: string) => nav.push(href),
    /** Reload the House and Senate lists past the proxy's cache. */
    refresh: () => {
      bump();
      retry();
      if (wantSenate) void senate.refetch();
      // a failed probe would keep holding the default session
      if (house2.isError) void house2.refetch();
    },
    /** A refresh is under way (the lists are loaded and reloading). */
    refreshing: (wantHouse && !!house.refreshing) || (refreshKey > 0 && wantSenate && senate.isFetching),
  };
}
