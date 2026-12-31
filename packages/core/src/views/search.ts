'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { congressApi, useGetBillQuery } from '@congress/api/generated';
import { useTrack, type SearchResult } from '../analytics';
import { billStage, sponsorName, sponsorTag } from '../bills';
import { allPages, useAsync, useNow } from '../fetching';
import { currentCongress, day, displayName, partyKey, stateCode } from '../format';
import { useNavigator } from '../nav';
import { memberHref, searchHref } from '../routes';
import { directHref, parseQuery, type Reading } from '../search';
import { useAppDispatch, useAppSelector, useAppStore, useDemoKey, type RootState } from '../store';

// /search?q=&congress= (params from parseSearchParams): the API has no full-text search, so
// the query is read as the records it could name (../search). One record with its Congress
// opens directly (replacing the search in history); anything else lists what it could be.
// The web view is apps/web/components/views/SearchView.tsx.

// Bills and amendments with no Congress given are listed in this many recent congresses.
export const SEARCH_RECENT = 4;
export const recentCongresses = (congress: number) => Array.from({ length: SEARCH_RECENT }, (_, i) => congress - i).filter((c) => c >= 1);

// What the search reads, with an example or three each (the "What you can type" card).
export const SEARCH_EXAMPLES: { ex: string[]; what: string }[] = [
  { ex: ['H.R. 3684', 'hr3684', '117 hr 3684'], what: 'A bill or resolution, any type, with or without the Congress.' },
  { ex: ['S.Amdt. 2137'], what: 'An amendment.' },
  { ex: ['PN1272-5'], what: 'A nomination (the current Congress unless given).' },
  { ex: ['Treaty Doc. 117-1'], what: 'A treaty.' },
  { ex: ['Roll 369', 'Senate vote 314'], what: 'A roll call in the current Congress and session, or as given ("117 senate vote 314").' },
  { ex: ['Warren', 'Oregon'], what: 'Members by name (from the current Congress\'s member list) or by state.' },
  { ex: ['https://www.congress.gov/bill/117th-congress/house-bill/3684'], what: 'A congress.gov or api.congress.gov link opens here.' },
];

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
// nothing was typed, and for a name (useMemberMatches sends that one).
function searchResult(state: RootState, q: string, congress: number, readings: Reading[], demoKey: boolean): SearchResult | undefined {
  if (!q.trim()) return undefined;
  const first = readings[0];
  if (!first || first.kind === 'external') return 'none';
  if (first.kind === 'member') return undefined;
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

// A bill number in one Congress, looked up for its title, sponsor and stage.
export function useBillLookup(r: Extract<Reading, { kind: 'bill' }>, congress: number) {
  const q = useGetBillQuery({ congress, billType: r.type, billNumber: r.number });
  const bill = q.data?.bill;
  const missing = (q.error as { status?: number } | undefined)?.status === 404;
  const sponsor = bill?.sponsors?.[0];
  const law = bill?.laws?.map((l) => `${l.type} ${l.number}`).join(', ');
  const meta = bill
    ? [sponsor && `${sponsorName(sponsor)} (${sponsorTag(sponsor)})`, law ? `Became ${law}` : bill.latestAction?.text, day(bill.latestAction?.actionDate)].filter(Boolean).join(' · ')
    : '';
  return { q, bill, missing, meta, stage: bill ? billStage(bill) : null };
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// The API has no name search: match the Congress's member list (a few pages, cached by the
// proxy for a day). The first 30 matches are listed.
export function useMemberMatches(name: string, congress: number) {
  const dispatch = useAppDispatch();
  const members = useAsync(
    (signal) =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, currentMember: false, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
  );
  const words = fold(name).split(/[\s,.]+/).filter(Boolean);
  const matches = (members.data || []).filter((m) => {
    const n = fold(m.name || '');
    return words.every((w) => n.includes(w));
  });
  // The search's event (see useSearch), sent from here: only this knows when the list is in.
  const send = useSearchEvent();
  const result = members.loading ? undefined : members.error ? 'error' : matches.length ? 'listed' : 'none';
  useEffect(() => {
    send(name, congress, 'member', result);
  }, [name, congress, result, send]);
  const rows = matches.slice(0, 30).map((m) => {
    const terms = m.terms?.item ?? [];
    return {
      key: m.bioguideId,
      href: memberHref(m.bioguideId),
      chamber: terms[terms.length - 1]?.chamber?.replace(/ of Representatives$/, ''),
      name: displayName(m.name),
      sub: [m.partyName, m.state].filter(Boolean).join(' · '),
      party: m.partyName,
      tag: [partyKey(m.partyName), stateCode(m.state) || m.state, m.district || null].filter(Boolean).join('-'),
    };
  });
  return { loading: members.loading, error: members.error, total: matches.length, rows };
}
