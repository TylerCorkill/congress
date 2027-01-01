'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getApiOrigin } from '@congress/api/base';
import { congressApi, useGetBillQuery } from '@congress/api/generated';
import { useTrack, type SearchResult } from '../analytics';
import { billListRow, billRowMeta, billStage, sponsorName, sponsorTag, withStatus, type BillLike, type SponsorLike } from '../bills';
import { rowLaws } from '../sentences';
import { allPages, readJson, sleep, statusOf, toError, useAsync, useNow, usePooledDetails } from '../fetching';
import { FIRST_CONGRESS, type FPPending } from '../fingerprint';
import { currentCongress, day, displayName, isBillType, ordinal, partyKey, stateCode } from '../format';
import { useNavigator } from '../nav';
import { hasHouseVotes, memberHref, searchHref } from '../routes';
import { citation, directHref, hrefOf, parseQuery, type Reading } from '../search';
import { loadFailed, useAppDispatch, useAppSelector, useAppStore, useDemoKey, type RootState } from '../store';
import { notYet, previousCongress, type PreviousLink } from '../newCongress';
import { fold } from '../text';
import { searchesTitles } from '../titleSearch';

// /search?q=&congress= (params from parseSearchParams): the API has no full-text search, so
// the query is read as the records it could name (../search). One record with its Congress
// opens directly (replacing the search in history); anything else lists what it could be.
// The web view is apps/web/components/views/SearchView.tsx.

// Bills and amendments with no Congress given are listed in this many recent congresses.
export const SEARCH_RECENT = 4;
export const recentCongresses = (congress: number) => Array.from({ length: SEARCH_RECENT }, (_, i) => congress - i).filter((c) => c >= 1);

// The page's words, the same on the web and in the app.
export const SEARCH_LABEL = 'Record number, member or state';
export const OTHER_WAYS = 'Other ways in';
export const NOT_A_PAGE = 'This app has no page for that link.';
export const NEEDS_KEY = 'Searching members by name needs a congress.gov API key.';
export const MEMBERS_SHOWN = 30;

// What the search reads, with an example or three each (the "Other ways in" frame).
export const SEARCH_EXAMPLES: { ex: string[]; what: string }[] = [
  { ex: ['H.R. 3684', 'hr3684', '117 hr 3684'], what: 'A bill or resolution of any type. Add the Congress to open one bill.' },
  { ex: ['S.Amdt. 2137'], what: 'An amendment.' },
  { ex: ['PN1272-5'], what: 'A nomination, in the chosen Congress unless you add one.' },
  { ex: ['Treaty Doc. 117-1'], what: 'A treaty.' },
  { ex: ['Roll 369', 'Senate vote 314'], what: 'A roll call vote, in the chosen Congress unless you add one, as in “117 senate vote 314”.' },
  { ex: ['Warren', 'Oregon'], what: 'A member by last name, or a state to see its members.' },
  { ex: ['https://www.congress.gov/bill/117th-congress/house-bill/3684'], what: 'A link from congress.gov or api.congress.gov.' },
];
export const exampleText = (ex: string) => (ex.length > 40 ? 'A bill page on congress.gov' : ex);

/** The sentence after "Read as …" when no Congress was given; '' otherwise. */
export const listedNote = (listed: boolean, congress: number) =>
  listed ? `No Congress was given, so the ${SEARCH_RECENT} most recent up to the ${ordinal(congress)} are listed.` : '';
export const noMatch = (q: string) => `Nothing matches “${q}”. Try a record number, a name or a state.`;
export const noMemberMatch = (q: string) => `No members match “${q}”. Try a last name or a state.`;
export const congressGovLabel = (q: string) => `Search congress.gov for “${q}”`;
export const membersTitle = (congress: number) => `Members of the ${ordinal(congress)} Congress`;
/** The line over the members found by name. */
export function memberSummary(total: number): string {
  if (total === 1) return '1 member matches. Open the name to see the record.';
  const cut = total > MEMBERS_SHOWN ? ` The first ${MEMBERS_SHOWN} are listed.` : '';
  return `${total.toLocaleString('en-US')} members match.${cut} Add a first name to narrow them.`;
}

/** One result, as RecordList draws it. */
export type SearchRow = { key: string; number: string; title: string; href?: string; meta?: string };
export type SearchSection = { key: string; title: string; rows: SearchRow[] };

const session = (n: number) => `${ordinal(n)} session`;

// The sections that need no lookup: every reading but bills and member names, which the
// views load, and a link with no page here. Roll calls are one section a chamber.
export function searchSections(readings: Reading[], congress: number): SearchSection[] {
  const sections: SearchSection[] = [];
  const add = (key: string, title: string, rows: SearchRow[]) => {
    const found = sections.find((s) => s.key === key);
    if (found) found.rows.push(...rows);
    else sections.push({ key, title, rows });
  };
  for (const r of readings) {
    const href = (c?: number) => hrefOf(r, c) as string;
    switch (r.kind) {
      case 'amendment':
        add(
          'amendment',
          `${citation(r)} in recent Congresses`,
          (r.congress ? [r.congress] : recentCongresses(congress)).map((c) => ({ key: String(c), number: citation(r), title: `Amendment in the ${ordinal(c)} Congress`, href: href(c) })),
        );
        break;
      case 'nomination':
        add('nomination', 'Nominations', [{ key: r.number, number: citation(r), title: `Nomination in the ${ordinal(r.congress)} Congress`, href: href() }]);
        break;
      case 'treaty':
        add('treaty', 'Treaties', [{ key: citation(r), number: citation(r), title: `Treaty of the ${ordinal(r.congress)} Congress`, href: href() }]);
        break;
      case 'vote':
        add(r.chamber, `${r.chamber} roll calls`, [
          {
            key: `${r.congress}-${r.session}`,
            number: `Roll ${r.roll}`,
            title: `${r.chamber} roll call ${r.roll}, ${ordinal(r.congress)} Congress, ${session(r.session)}`,
            href: href(),
            meta: r.chamber === 'House' && !hasHouseVotes(r.congress) ? 'On the site of the Clerk of the House.' : undefined,
          },
        ]);
        break;
      case 'link':
        add('link', 'Link', [{ key: r.href, number: 'Link', title: r.text, href: r.href }]);
        break;
      case 'state':
        add('state', 'Members by state', [{ key: r.code, number: r.code, title: `Members from ${r.name}`, href: href() }]);
        break;
    }
  }
  return sections;
}

export const billSectionTitle = (r: Extract<Reading, { kind: 'bill' }>) => `${citation(r)} in recent Congresses`;
const inCongress = (r: Reading, congress: number) => `${citation(r)} in the ${ordinal(congress)} Congress`;

/** A bill number in one Congress, linked without a lookup (the demo key). */
export const demoBillRow = (r: Extract<Reading, { kind: 'bill' }>, congress: number): SearchRow => ({
  key: String(congress),
  number: citation(r),
  title: inCongress(r, congress),
  href: hrefOf(r, congress) as string,
  meta: 'Details are skipped on the demo key.',
});

// Each search (a query in a Congress) sends one `search` event, once its result is known;
// never the text. The ref holds the last search sent, so re-renders and strict mode don't
// send it again. No result yet means nothing is sent (and nothing ever is, if left first).
function useSearchEvent() {
  const track = useTrack();
  const sent = useRef('');
  return useCallback(
    (q: string, congress: number, kind: Reading['kind'] | undefined, result: SearchResult | undefined) => {
      const search = JSON.stringify([q, congress]);
      if (!result || sent.current === search) return;
      sent.current = search;
      track('search', { kind: kind ?? 'unknown', result });
    },
    [track],
  );
}

// What came of looking a bill number up in the recent congresses: the answers to the rows'
// useBillLookup requests, read from the store (this makes no request).
function billResult(state: RootState, r: Extract<Reading, { kind: 'bill' }>, congress: number): SearchResult | undefined {
  const answers = recentCongresses(congress).map((c) => congressApi.endpoints.getBill.select({ congress: c, billType: r.type, billNumber: r.number })(state));
  if (answers.some((a) => a.data?.bill)) return 'listed';
  if (!answers.every((a) => a.isSuccess || a.isError)) return undefined;
  return answers.some((a) => a.isError && (a.error as { status?: unknown }).status !== 404) ? 'error' : 'none';
}

// The result of a search as useSearch knows it; undefined while it isn't known, when
// nothing was typed, and for a name or words (useFoundEvent sends those).
function searchResult(state: RootState, q: string, congress: number, readings: Reading[], demoKey: boolean): SearchResult | undefined {
  if (!q.trim()) return undefined;
  const first = readings[0];
  if (!first || first.kind === 'member') return undefined;
  if (first.kind === 'external') return 'none';
  if (directHref(readings)) return 'opened';
  // A bill that isn't opened has no Congress. On the demo key its rows aren't looked up.
  return first.kind === 'bill' && !demoKey ? billResult(state, first, congress) : 'listed';
}

export function useSearch({ q, congress }: { q: string; congress: number }) {
  const nav = useNavigator();
  const now = useNow();
  const readings = useMemo(() => parseQuery(q, { congress, current: currentCongress(), year: new Date(now).getFullYear() }), [q, congress, now]);
  const direct = directHref(readings);
  // The search box's text.
  const [value, setValue] = useState(q);

  const store = useAppStore();
  const demoKey = useDemoKey();
  const send = useSearchEvent();
  const result = useAppSelector((state) => searchResult(state, q, congress, readings, demoKey));
  // Above the replace below: the event has to be sent while the page is still /search.
  useEffect(() => {
    // Read the store again: after Back a failed lookup is still there on render, though the
    // rows (whose effects run before this one) are already asking again.
    send(q, congress, readings[0]?.kind, searchResult(store.getState(), q, congress, readings, demoKey));
  }, [result, q, congress, readings, demoKey, store, send]);

  // One record with its Congress: go straight there (replace, so Back skips the search).
  useEffect(() => {
    if (direct) nav.replace(direct);
  }, [direct, nav]);

  const first = readings[0];
  return {
    q,
    congress,
    readings,
    direct,
    /** Bills or amendments with no Congress: the recent congresses are listed. */
    listed: !!first && (first.kind === 'bill' || first.kind === 'amendment') && !first.congress,
    value,
    setValue,
    /** Search for the box's text. */
    submit: () => {
      if (value.trim()) nav.push(searchHref(value.trim(), congress));
    },
    exampleHref: (ex: string) => searchHref(ex, congress),
  };
}

// A bill number in one Congress, looked up for its title, sponsor, stage and status sentence.
export function useBillLookup(r: Extract<Reading, { kind: 'bill' }>, congress: number) {
  const q = useGetBillQuery({ congress, billType: r.type, billNumber: r.number });
  const bill = q.data?.bill;
  const missing = (q.error as { status?: number } | undefined)?.status === 404;
  const sponsor = bill?.sponsors?.[0];
  // Its law numbers, if the latest action bears them: both apps show these, not `bill.laws`.
  const law = rowLaws(bill?.laws, bill?.latestAction, r.type)?.map((l) => `${l.type} ${l.number}`).join(', ');
  const meta = bill
    ? [sponsor && `${sponsorName(sponsor)} (${sponsorTag(sponsor)})`, law ? `Became ${law}` : bill.latestAction?.text, day(bill.latestAction?.actionDate)].filter(Boolean).join(' · ')
    : '';
  const status = bill ? withStatus(bill as BillLike).status : null;
  // What the row says: the bill's title, sponsor, status and date, or why there are none.
  const row: SearchRow & { status?: string; plain: boolean; law?: string; date?: string; loading: boolean; failed: boolean } = {
    key: String(congress),
    number: citation(r),
    title: missing ? `No ${inCongress(r, congress)}` : bill?.title || inCongress(r, congress),
    href: missing || q.isLoading ? undefined : (hrefOf(r, congress) as string),
    meta: bill
      ? [`${ordinal(congress)} Congress`, billRowMeta({ sponsor, supporters: 0 })].filter(Boolean).join(', ')
      : q.error && !missing
        ? toError(q.error).message
        : undefined,
    status: status?.text,
    plain: !!status?.plain,
    law: law || undefined,
    date: day(bill?.latestAction?.actionDate) || undefined,
    loading: q.isLoading,
    failed: !bill && !!q.error && !missing,
  };
  return { q, bill, missing, law, meta, stage: bill ? billStage(bill) : null, status, row, retry: q.refetch };
}

// The API has no name search: match the Congress's member list (a few pages, cached by the
// proxy for a day). The first 30 matches are listed. Nothing is loaded unless enabled.
export function useMemberMatches(name: string, congress: number, enabled = true) {
  const dispatch = useAppDispatch();
  const [attempt, setAttempt] = useState(0);
  const members = useAsync(
    (signal) =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, currentMember: false, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
    enabled,
    attempt,
  );
  const words = fold(name).split(/[\s,.]+/).filter(Boolean);
  const matches = (members.data || []).filter((m) => {
    const n = fold(m.name || '');
    return words.every((w) => n.includes(w));
  });
  const rows = matches.slice(0, MEMBERS_SHOWN).map((m, i) => {
    const terms = m.terms?.item ?? [];
    const chamber = terms[terms.length - 1]?.chamber?.replace(/ of Representatives$/, '');
    return {
      key: m.bioguideId ?? `member-${i}`,
      href: memberHref(m.bioguideId),
      chamber,
      name: displayName(m.name),
      sub: [m.partyName, m.state].filter(Boolean).join(' · '),
      // The party in words ("Democrat"), and the seat: the state, and a representative's district.
      partyWord: m.partyName === 'Democratic' ? 'Democrat' : m.partyName,
      place: [m.state, chamber === 'House' && m.district ? `district ${m.district}` : ''].filter(Boolean).join(', '),
      party: m.partyName,
      tag: [partyKey(m.partyName), stateCode(m.state) || m.state, m.district || null].filter(Boolean).join('-'),
    };
  });
  // No member list at all is not the same as no match in it.
  const nothingYet = members.data && !members.data.length ? notYet('members', congress, (c) => searchHref(name, c)) : null;
  return { loading: members.loading, error: members.error, total: matches.length, rows, notYet: nothingYet, retry: () => setAttempt((n) => n + 1) };
}

// ---------- bill titles ----------
// The server holds each Congress's titles (/api/search/bills/{congress}); what matches, and
// in what order, is ../titleSearch's. Both apps draw what useTitleMatches returns.

/** The field's label where titles are searched. */
export const TITLE_SEARCH_LABEL = 'Bill number, words in a title, or a member';
/** Matches on the search page, and on a page of the full list (&show=titles). */
export const TITLES_SHOWN = 12;
export const TITLES_PAGE = 50;
export const TITLES_SEARCHING = 'Searching bill titles…';
export const TITLES_FAILED = 'Bill titles could not be searched.';

const number = (n: number) => n.toLocaleString('en-US');
export const titlesCount = (total: number) => (total === 1 ? '1 bill matches' : `${number(total)} bills match`);
export function titlesOrder(total: number, closest: boolean, congress: number): string {
  const from = `From the ${ordinal(congress)} Congress`;
  if (total === 1) return `${from}.`;
  return `${from}, newest first${closest ? ' after the closest match' : ''}.`;
}
export const titlesPreparing = (congress: number) => `Gathering bill titles for the ${ordinal(congress)} Congress. This can take up to a minute.`;
export const titlesNeedKey = (name: boolean) => `Searching ${name ? 'members and ' : ''}bill titles needs a congress.gov API key.`;
export const noTitleMatch = (q: string, congress: number) => `No bill titles in the ${ordinal(congress)} Congress match “${q}”.`;
export const nothingMatches = (q: string, congress: number) =>
  `Nothing matches “${q}” in the ${ordinal(congress)} Congress. Try fewer words, a bill number or a member’s name.`;

/** The route's 200. listed: the bills in the Congress's list, matching or not. */
type TitlePage = {
  total: number;
  listed: number;
  closest: boolean;
  bills: { type: string; number: string; title: string; introducedDate: string; latestAction: { text: string; actionDate: string } | null }[];
};

// One page of matches, asking again every 2 seconds while the server reads the Congress's
// list. An offset past the end is the last page's.
async function loadTitles(q: string, congress: number, offset: number, limit: number, signal: AbortSignal, onProgress: (p: FPPending) => void): Promise<TitlePage & { offset: number }> {
  const ask = (from: number) => fetch(`${getApiOrigin()}/api/search/bills/${congress}?${new URLSearchParams({ q, offset: String(from), limit: String(limit) })}`, { signal });
  let res = await ask(offset);
  while (res.status === 202) {
    onProgress(await readJson<FPPending>(res));
    await sleep(2000, signal);
    res = await ask(offset);
  }
  const page = await readJson<TitlePage>(res);
  if (!offset || offset < page.total) return { ...page, offset };
  const last = Math.max(0, Math.floor((page.total - 1) / limit) * limit);
  return loadTitles(q, congress, last, limit, signal, onProgress);
}

export type TitlePager = { offset: number; size: number; total: number; hrefFor: (offset: number) => string };
/** The count, the sentence under it and, in the full list, its pager. */
type TitleHead = { heading: string; note: string; pager?: TitlePager };
export type TitleRow = ReturnType<typeof billListRow> & {
  /** The sponsor; none until it is looked up, or if the lookup fails or the bill has none. */
  meta?: string;
  /** The sponsor is still coming. */
  loading: boolean;
};
export type TitleNone = {
  /** Under members (or a state) that did match. */
  words: string;
  /** When nothing else matched either. */
  nothingWords: string;
  /** The same search one Congress back; none at the 93rd. */
  previous?: PreviousLink;
};

/** full: the &show=titles list, which stands in place of the page's other sections. */
export type TitleMatchesView =
  | { state: 'off'; full: false }
  | { state: 'needsKey'; full: boolean; words: string }
  /** Asked, no answer yet. head: kept from the page before of the same search. */
  | { state: 'searching'; full: boolean; words: string; head?: TitleHead }
  /** progress: "1,250 of 21,054", apart from words so that only those are announced. */
  | { state: 'preparing'; full: boolean; words: string; progress?: string }
  | { state: 'failed'; full: boolean; words: string; message: string; retry: () => void }
  | { state: 'ready'; full: boolean; total: number; head?: TitleHead; rows: TitleRow[]; all?: { label: string; href: string }; none?: TitleNone };

type TitleAnswer = { search: string; key: string; page?: TitlePage & { offset: number }; error?: string; progress?: FPPending };

/**
 * The bills whose titles match q, when q reads as a member, a state or nothing; off for a
 * record or a query too short. active: false stops asking (a screen under another one) and
 * keeps what has arrived.
 */
export function useTitleMatches({ q, congress, show, offset = 0, active = true }: { q: string; congress: number; show?: 'titles'; offset?: number; active?: boolean }): TitleMatchesView {
  const demoKey = useDemoKey();
  const dispatch = useAppDispatch();
  const now = useNow();
  const query = q.trim();
  const readings = parseQuery(query, { congress, current: currentCongress(), year: new Date(now).getFullYear() });
  const wanted = congress >= FIRST_CONGRESS && searchesTitles(query) && readings.every((r) => r.kind === 'member' || r.kind === 'state');
  const full = wanted && show === 'titles';
  const limit = full ? TITLES_PAGE : TITLES_SHOWN;
  const from = full ? offset : 0;

  // What is kept says which search it answers, so it is never drawn under another one.
  const search = `${congress}|${query}`;
  const key = `${search}|${from}|${limit}`;
  const [answer, setAnswer] = useState<TitleAnswer>({ search: '', key: '' });
  const current = answer.key === key ? answer : undefined;
  const answered = !!current && (!!current.page || current.error !== undefined);
  const ask = wanted && !demoKey && active && !answered;

  useEffect(() => {
    if (!ask) return;
    const ctrl = new AbortController();
    const keep = (a: Partial<TitleAnswer>) => {
      if (!ctrl.signal.aborted) setAnswer({ search, key, ...a });
    };
    loadTitles(query, congress, from, limit, ctrl.signal, (progress) => keep({ progress })).then(
      (page) => keep({ page }),
      (e: unknown) => {
        // This load bypasses the store: report it there. Leaving it midway isn't a failure.
        if (!ctrl.signal.aborted) dispatch(loadFailed({ endpoint: 'bill-titles', status: statusOf(e) }));
        keep({ error: toError(e).message });
      },
    );
    return () => ctrl.abort();
  }, [ask, search, key, query, congress, from, limit, dispatch]);

  // The page last answered for this search: it holds the count while another page loads.
  const [last, setLast] = useState<TitleAnswer>();
  if (current?.page && current !== last) setLast(current);

  const page = current?.page;
  const items = page?.bills ?? [];
  const billKey = (b: TitlePage['bills'][number]) => `${congress}-${b.type}-${b.number}`;
  const details = usePooledDetails<TitlePage['bills'][number], { sponsor?: SponsorLike; laws?: unknown[] }>(
    items,
    billKey,
    async (b) => {
      if (!isBillType(b.type)) throw new Error('Not a bill');
      const { bill } = await dispatch(congressApi.endpoints.getBill.initiate({ congress, billType: b.type, billNumber: Number(b.number) }, { subscribe: false })).unwrap();
      return { sponsor: bill?.sponsors?.[0], laws: bill?.laws };
    },
    items.length > 0,
  );

  if (!wanted) return { state: 'off', full: false };
  if (demoKey) return { state: 'needsKey', full, words: titlesNeedKey(readings.some((r) => r.kind === 'member')) };
  const head = (p: TitlePage & { offset: number }): TitleHead => ({
    heading: titlesCount(p.total),
    note: titlesOrder(p.total, p.closest, congress),
    pager: full && p.total > TITLES_PAGE ? { offset: p.offset, size: TITLES_PAGE, total: p.total, hrefFor: (o) => searchHref(query, congress, { offset: o }) } : undefined,
  });
  if (current?.error !== undefined)
    return {
      state: 'failed',
      full,
      words: TITLES_FAILED,
      message: current.error,
      // with the failure forgotten, it is asked again
      retry: () => setAnswer({ search: '', key: '' }),
    };
  if (!page) {
    const progress = current?.progress;
    if (progress) return { state: 'preparing', full, words: titlesPreparing(congress), progress: progress.total ? `${number(progress.done)} of ${number(progress.total)}` : undefined };
    const before = full && last?.search === search && last.page?.total ? head(last.page) : undefined;
    return { state: 'searching', full, words: TITLES_SEARCHING, head: before };
  }

  const rows = items.map((b) => {
    const d = details.get(billKey(b));
    const row = billListRow(withStatus({ ...b, congress, latestAction: b.latestAction ?? undefined, laws: d?.laws }), now);
    return { ...row, meta: (d && billRowMeta({ sponsor: d.sponsor, supporters: 0 })) || undefined, loading: d === undefined };
  });
  let none: TitleNone | undefined;
  if (!page.total) {
    const back = congress > FIRST_CONGRESS ? congress - 1 : 0;
    const elsewhere = (c: number) => searchHref(query, c, full ? {} : undefined);
    // A Congress that has just begun may have no bills at all: that is not "no match".
    const empty = page.listed ? null : notYet('bills', congress, elsewhere);
    none = empty
      ? { words: empty.words, nothingWords: empty.words, previous: previousCongress(congress, elsewhere) }
      : {
          words: noTitleMatch(query, congress),
          nothingWords: nothingMatches(query, congress),
          previous: back ? { label: `Search the ${ordinal(back)} Congress`, href: elsewhere(back) } : undefined,
        };
  }
  return {
    state: 'ready',
    full,
    total: page.total,
    head: page.total ? head(page) : undefined,
    rows,
    all: !full && page.total > TITLES_SHOWN ? { label: `All ${number(page.total)} bills`, href: searchHref(query, congress, {}) } : undefined,
    none,
  };
}

/**
 * The `search` event of a name or of words, whose result is the members and the bill titles
 * they match; useSearch sends every other search's. Either having a match is enough to send
 * it; otherwise it waits for both. None on the demo key, which looks up neither, and none for
 * a page of the full list, which is the same search.
 */
export function useFoundEvent({
  q,
  congress,
  readings,
  members,
  titles,
}: {
  q: string;
  congress: number;
  readings: Reading[];
  members: Pick<ReturnType<typeof useMemberMatches>, 'loading' | 'error' | 'total'>;
  titles: TitleMatchesView;
}) {
  const send = useSearchEvent();
  const demoKey = useDemoKey();
  const kind = readings[0]?.kind;
  const ours = !!q.trim() && (!kind || kind === 'member') && !titles.full && !(demoKey && (kind || titles.state !== 'off'));
  const result = ours ? foundResult(kind ? memberResult(members) : 'none', titleResult(titles)) : undefined;
  useEffect(() => {
    send(q, congress, kind, result);
  }, [q, congress, kind, result, send]);
}

const memberResult = (m: { loading: boolean; error?: Error; total: number }): SearchResult | undefined =>
  m.loading ? undefined : m.error ? 'error' : m.total ? 'listed' : 'none';
const titleResult = (t: TitleMatchesView): SearchResult | undefined =>
  t.state === 'off' ? 'none' : t.state === 'failed' ? 'error' : t.state === 'ready' ? (t.total ? 'listed' : 'none') : undefined;
function foundResult(...results: (SearchResult | undefined)[]): SearchResult | undefined {
  if (results.includes('listed')) return 'listed';
  if (results.includes(undefined)) return undefined;
  return results.includes('error') ? 'error' : 'none';
}
