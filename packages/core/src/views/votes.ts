'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetHouseVotesByCongressAndSessionQuery } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useTrack, type FilterName } from '../analytics';
import { allPages, toError, useAsync, useKeyedPool, useNow, useRefresh, useThrottled } from '../fetching';
import { currentCongress, congressFirstYear, ordinal, partyKey } from '../format';
import { useNavigator } from '../nav';
import type { VotesParams } from '../routeParams';
import { voteHref, withParams } from '../routes';
import { senateApi, useAppDispatch, useDemoKey, useGetSenateVoteListQuery } from '../store';
import { houseShares, houseVoteRow, senateVoteRow, voteKey, voteOutcome, type RollCall, type VoteRow } from '../votes';

// /votes (params from parseVotesParams): House and Senate roll calls of one session side
// by side (#4 "Votes"). House rows come from the congress.gov house-vote list, which has no
// question or tally: each row's detail fills them in, 6 at a time, for the rows on screen
// (every row once "Map every vote" or the margin sort asks for them). Senate rows come
// whole from senate.gov's vote menu. Demo mode skips the per-vote lookups. The web view is
// apps/web/components/views/VotesView.tsx.

export type { VotesParams } from '../routeParams';
export type HouseVoteItem = NonNullable<G.GetHouseVotesByCongressAndSessionApiResponse['houseRollCallVotes']>[number];
export type HouseVoteDetail = NonNullable<G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse['houseRollCallVote']>;
/** [Yes, No] by party. */
export type PartySplit = { D: [number, number]; R: [number, number] };

export const VOTES_PAGE = 50;
const sub0 = { subscribe: false } as const;

// Result filter, sort (newest first or closest margin; unknown tallies last) and the page.
export function arrangeVotes(rows: VoteRow[], result: string, sort: string, offset: number) {
  const filtered = result === 'passed' || result === 'failed' ? rows.filter((r) => voteOutcome(r.result) === result) : rows;
  const newest = (a: VoteRow, b: VoteRow) => b.date.localeCompare(a.date) || a.chamber.localeCompare(b.chamber) || b.roll - a.roll;
  const margin = (r: VoteRow) => (r.yes != null && r.no != null ? Math.abs(r.yes - r.no) : Infinity);
  const sorted = [...filtered].sort(sort === 'margin' ? (a, b) => margin(a) - margin(b) || newest(a, b) : newest);
  return { filtered, sorted, page: sorted.slice(offset, offset + VOTES_PAGE) };
}

// The rows with a known tally, oldest first: the margin chart's bars.
export const marginRows = (rows: VoteRow[]) =>
  rows.filter((r) => r.yes != null && r.no != null).sort((a, b) => a.date.localeCompare(b.date) || a.chamber.localeCompare(b.chamber) || a.roll - b.roll);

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
  const now = useNow();
  const [mapAll, setMapAll] = useState(false);
  const [allHouse, setAllHouse] = useState(false);
  const wantHouse = chamber !== 'senate';
  const wantSenate = chamber !== 'house';

  // Default session: the later one once its year has begun, unless it has no votes yet.
  const dflt = congress < currentCongress() || now >= Date.UTC(congressFirstYear(congress) + 1, 0, 3) ? 2 : 1;
  const probe = sessionParam === 0 && dflt === 2;
  const senate2 = useGetSenateVoteListQuery({ congress, session: 2 }, { skip: !probe || !wantSenate });
  const house2 = useGetHouseVotesByCongressAndSessionQuery({ congress, session: 2, limit: 1 }, { skip: !probe || !wantHouse });
  const settled = (q: { isUninitialized: boolean; isFetching: boolean; data?: unknown; error?: unknown }) => q.isUninitialized || (!q.isFetching && (q.data || q.error));
  const s2Empty = probe && settled(senate2) && settled(house2) && !senate2.data?.votes.length && !house2.data?.houseRollCallVotes?.length;
  const session = sessionParam || (s2Empty ? 1 : dflt);

  const senate = useGetSenateVoteListQuery({ congress, session }, { skip: !wantSenate });
  // Pull to refresh (native): refetch the lists past the proxy's cache.
  const [refreshKey, bump] = useRefresh();
  const house = useAsync(
    (signal) =>
      allPages(
        (o, l) =>
          dispatch(
            congressApi.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: session as 1 | 2, offset: o, limit: l }, { subscribe: false, forceRefetch: refreshKey > 0 }),
          ).unwrap(),
        (r) => r.houseRollCallVotes,
        // The DEMO_KEY gets the newest page only: about 10 requests an hour.
        { maxPages: demoKey ? 1 : 6, signal },
      ),
    [congress, session, demoKey, refreshKey],
    wantHouse,
  );
  const houseItems = useMemo(() => (house.data || []) as HouseVoteItem[], [house.data]);
  const houseByKey = useMemo(
    () => new Map(houseItems.map((h) => [voteKey({ chamber: 'House', session: h.sessionNumber ?? session, roll: h.rollCallNumber ?? 0 }), h])),
    [houseItems, session],
  );

  const senateRows = useMemo(() => (senate.data?.votes || []).map((v) => senateVoteRow(congress, session, v)), [senate.data, congress, session]);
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
  const houseDetails = useThrottled(
    useKeyedPool<HouseVoteDetail>(
      houseKeys,
      async (k) => {
        const h = houseByKey.get(k)!;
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
    ),
  );
  const senateSplits = useThrottled(
    useKeyedPool<PartySplit>(
      mapAll && !demoKey ? senateRows.map(voteKey) : [],
      async (k) => {
        const roll = Number(k.split('-')[1]);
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
    ),
  );

  const rows = useMemo(() => {
    const out: VoteRow[] = [];
    if (wantHouse) for (const [k, h] of houseByKey) out.push(houseVoteRow(h, houseDetails.get(k)));
    if (wantSenate) out.push(...senateRows);
    return out;
  }, [wantHouse, wantSenate, houseByKey, houseDetails, senateRows]);

  const { filtered, sorted, page } = arrangeVotes(rows, result, sort, offset);
  const shownSenateRows = useMemo(() => (wantSenate ? senateRows : []), [wantSenate, senateRows]);
  const margins = useMemo(() => marginRows(filtered), [filtered]);
  const points = useMemo(() => partyLinePoints(houseDetails, houseByKey, shownSenateRows, senateSplits), [houseDetails, houseByKey, shownSenateRows, senateSplits]);
  const mapping = mapAll && (shownSenateRows.some((r) => !senateSplits.has(voteKey(r))) || [...houseByKey.keys()].some((k) => !houseDetails.has(k)));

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

  const loading = (wantHouse && house.loading) || (wantSenate && senate.isLoading);
  const errors = [
    wantHouse && house.error && `House roll calls: ${house.error.message}`,
    wantSenate && senate.error && `Senate roll calls: ${toError(senate.error).message}`,
  ].filter(Boolean) as string[];
  const houseTotal = wantHouse ? houseItems.length : 0;
  const houseLoaded = [...houseByKey.keys()].filter((k) => houseDetails.has(k)).length;

  return {
    chamber,
    congress,
    session,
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
    houseDetails,
    houseTotal,
    houseLoaded,
    /** A House row on this page still waiting for its detail. */
    pendingHouse: (r: VoteRow) => r.chamber === 'House' && !r.question && !demoKey && !houseDetails.has(voteKey(r)),
    /** Every House tally is wanted (the map, the margin sort or "Load every House tally"). */
    wantAll,
    loadAllHouse: () => setAllHouse(true),
    marginRows: margins,
    /** The chambers among the filtered rows (the margin chart's legend). */
    chambers: new Set(filtered.map((r) => r.chamber)),
    mapAll,
    mapEveryVote: () => setMapAll(true),
    /** Still loading party totals for the map. */
    mapping,
    points,
    setSession: (s: string) => choose('session', s, String(session), { session: s, offset: '' }),
    setResult: (r: string) => choose('result', r, shownResult, { result: r, offset: '' }),
    setSort: (s: string) => choose('sort', s, shownSort, { sort: s, offset: '' }),
    pageHref,
    open: (r: VoteRow) => nav.push(voteHref(r.chamber, r.congress, r.session, r.roll)),
    openHref: (href: string) => nav.push(href),
    /** Reload the House and Senate lists past the proxy's cache. */
    refresh: () => {
      bump();
      if (wantSenate) void senate.refetch();
    },
    /** A refresh is under way (the lists are loaded and reloading). */
    refreshing: refreshKey > 0 && ((wantHouse && house.loading) || (wantSenate && senate.isFetching)),
  };
}
