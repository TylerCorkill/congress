'use client';

import { useEffect, useMemo, useState } from 'react';
import { congressApi, useGetBillQuery } from '@congress/api/generated';
import { billRowMeta, billStage, sponsorName, sponsorTag, withStatus, type BillLike } from '../bills';
import { rowLaws } from '../sentences';
import { allPages, toError, useAsync, useNow } from '../fetching';
import { currentCongress, day, displayName, ordinal, partyKey, stateCode } from '../format';
import { useNavigator } from '../nav';
import { hasHouseVotes, memberHref, searchHref } from '../routes';
import { citation, directHref, hrefOf, parseQuery, type Reading } from '../search';
import { useAppDispatch } from '../store';
import { notYet } from '../newCongress';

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

export function useSearch({ q, congress }: { q: string; congress: number }) {
  const nav = useNavigator();
  const now = useNow();
  const readings = useMemo(() => parseQuery(q, { congress, current: currentCongress(), year: new Date(now).getFullYear() }), [q, congress, now]);
  const direct = directHref(readings);
  // The search box's text.
  const [value, setValue] = useState(q);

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

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// The API has no name search: match the Congress's member list (a few pages, cached by the
// proxy for a day). The first 30 matches are listed.
export function useMemberMatches(name: string, congress: number) {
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
    true,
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
