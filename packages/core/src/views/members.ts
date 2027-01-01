'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { congressApi } from '@congress/api/generated';
import type { MemberListItem } from '@congress/api/types';
import { useTrack, useTrackText, type FilterName } from '../analytics';
import { allPages, useAsync, useRefresh } from '../fetching';
import type { StateTileData } from '../charts/fingerprint';
import { FIRST_CONGRESS, STATE_GRID, stateName } from '../fingerprint';
import { currentCongress, congressFirstYear, PAGE_SIZE, PARTY_NAME, partyKey, plural, STATES, stateCode, type PartyKey } from '../format';
import { fold } from '../memberList';
import { useNavigator } from '../nav';
import type { MemberStatus, MembersParams } from '../routeParams';
import { memberHref, withParams } from '../routes';
import { useAppDispatch } from '../store';
import type { Chip } from '../ui';
import { membersCount, membersIntro } from './memberWords';
import { notYet } from '../newCongress';

// /members?state=&chamber=&party=&current=&q=&congress= (params from parseMembersParams): one
// list of members (#4 "Members"), the state map's counts and the party counts. It loads every
// member of the Congress once (getMembersByCongressNumber, all pages) and filters that here
// (state, chamber, party, current or former, name), since the map needs every state's count
// and congress.gov filters by none of the rest; the list pages here too. The web view is
// apps/web/components/views/MembersView.tsx.

export type { MemberChamber, MemberParty, MemberStatus, MembersParams } from '../routeParams';

type Term = { chamber?: string; startYear?: number; endYear?: number };
const termsOf = (m: MemberListItem): Term[] => [...(m.terms?.item || [])].sort((a, b) => (a.startYear || 0) - (b.startYear || 0));
// A current member's latest term has no end year.
export const isCurrentMember = (m: MemberListItem) => {
  const t = termsOf(m);
  return t.length > 0 && t[t.length - 1].endYear == null;
};
// The chamber they sat in during this Congress (the Congress list), else their latest.
export function memberChamber(m: MemberListItem, congress?: number): 'Senate' | 'House' {
  const t = termsOf(m);
  const y = congress ? congressFirstYear(congress) : 0;
  const during = congress ? t.filter((x) => (x.startYear || 0) <= y + 1 && (x.endYear ?? Infinity) >= y) : [];
  const term = during[during.length - 1] || t[t.length - 1];
  return /senate/i.test(term?.chamber || '') ? 'Senate' : 'House';
}

/**
 * The name search: every typed word is in the member's name or their state's full name, in
 * any order, ignoring case and accents. State codes don't match.
 */
export function matchesMember(m: MemberListItem, query: string): boolean {
  const name = fold(m.name || '');
  const state = fold(STATES[stateCode(m.state)] || '');
  return fold(query)
    .split(/[\s,]+/)
    .every((word) => name.includes(word) || state.includes(word));
}

// Ties keep the party bar's order.
const PARTIES: PartyKey[] = ['D', 'I', 'R'];

/** How long typing pauses before the name search goes into the address. */
export const SEARCH_PAUSE_MS = 300;

// ?current=true|false|all
const currentParam = (s: string) => (s === 'current' ? 'true' : s === 'former' ? 'false' : s);

export function useMembersView({ state, chamber, party, status: statusParam, q, congress, offset }: MembersParams) {
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const track = useTrack();
  const trackText = useTrackText('members');
  // The "Go to Bioguide ID" field.
  const [bio, setBio] = useState('');
  // A past Congress's list would be mostly former members, so it shows everyone by default.
  const status: Exclude<MemberStatus, ''> = statusParam || (congress === currentCongress() ? 'current' : 'all');

  // Pull to refresh (native): reload past the proxy's cache.
  const [refreshKey, bump] = useRefresh();
  const { data, loading, error, refreshing } = useAsync(
    (signal) =>
      allPages(
        (o, l) =>
          // currentMember=false: without it congress.gov lists only members serving today.
          dispatch(
            congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, offset: o, limit: l, currentMember: false }, { subscribe: false, forceRefetch: refreshKey > 0 }),
          ).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
    true,
    refreshKey,
  );
  const loaded = useMemo(() => (data || []) as MemberListItem[], [data]);

  // Current, former or everyone: who the intro counts (with the state).
  const served = useMemo(() => loaded.filter((m) => (status === 'current' ? isCurrentMember(m) : status === 'former' ? !isCurrentMember(m) : true)), [loaded, status]);
  // Everyone the map counts: the filters except the state and the name.
  const scoped = useMemo(
    () =>
      served
        .filter((m) => !chamber || memberChamber(m, congress).toLowerCase() === chamber)
        .filter((m) => !party || partyKey(m.partyName) === party),
    [served, chamber, party, congress],
  );
  const list = useMemo(() => {
    const ch = (m: MemberListItem) => memberChamber(m, congress);
    return scoped
      .filter((m) => !state || stateCode(m.state) === state)
      .filter((m) => !q || matchesMember(m, q))
      .sort((a, b) =>
        state ? ch(b).localeCompare(ch(a)) || (a.district || 0) - (b.district || 0) || String(a.name).localeCompare(String(b.name)) : String(a.name).localeCompare(String(b.name)),
      );
  }, [scoped, q, state, congress]);
  const page = list.slice(offset, offset + PAGE_SIZE);
  // The chamber a row shows: the one they sat in during this Congress.
  const chamberOf = (m: MemberListItem) => memberChamber(m, congress);

  // The list's members by party, largest first.
  const partyCounts: Record<PartyKey, number> = { D: 0, I: 0, R: 0 };
  for (const m of list) partyCounts[partyKey(m.partyName)]++;
  const parties = PARTIES.map((p) => ({ party: p, count: partyCounts[p] })).sort((a, b) => b.count - a.count);

  const base = { state, chamber, party, current: currentParam(statusParam), q, congress: congress === currentCongress() ? '' : congress };
  const href = (o: Record<string, unknown>) => withParams('/members', { ...base, ...o });
  const go = (o: Record<string, unknown>) => nav.push(href({ ...o, offset: '' }), { scroll: false });
  // Send `filter` before the address changes, unless the control already shows the value.
  const choose = (name: FilterName, value: string, shown: string, o: Record<string, unknown>) => {
    if (value !== shown) track('filter', { list: 'members', name });
    go(o);
  };

  // The name field. `sent` is the search typing last put in the address, `seen` the address's.
  const [typed, setTyped] = useState({ text: q, seen: q, sent: q });
  // A new search in the address that typing didn't put there (Back, "Clear", a chip) refills the field.
  if (typed.seen !== q) setTyped({ text: q === typed.sent ? typed.text : q, seen: q, sent: q });
  // The app's navigator drops a search that comes due after another page has opened, so the
  // screen asks again when it is shown again.
  const [asked, setAsked] = useState(0);
  const resendSearch = useCallback(() => setAsked((n) => n + 1), []);
  useEffect(() => {
    const next = typed.text.trim();
    if (next === q) return;
    const timer = setTimeout(() => {
      setTyped((s) => ({ ...s, sent: next }));
      const current = currentParam(statusParam);
      nav.replace(withParams('/members', { state, chamber, party, current, q: next, congress: congress === currentCongress() ? '' : congress }), { scroll: false });
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed.text, asked, q, state, chamber, party, statusParam, congress, nav]);

  // The state map: each state's count among `scoped`, and the address the state field gives.
  const counts = new Map<string, number>();
  for (const m of scoped) counts.set(stateCode(m.state), (counts.get(stateCode(m.state)) || 0) + 1);
  const tiles: StateTileData[] = Object.entries(STATE_GRID).map(([code, [col, row]]) => {
    // No counts until the list is in, or while it is empty: a dash, not a 0.
    const n = data && loaded.length ? counts.get(code) || 0 : null;
    return {
      code,
      col,
      row,
      value: n,
      text: n?.toLocaleString(),
      label: n == null ? stateName(code) : `${stateName(code)}: ${n ? plural(n, 'member') : 'no members'}`,
      href: href({ state: code }),
      current: code === state,
    };
  });

  const chips = [
    q && { label: `“${q}”`, href: href({ q: '' }) },
    state && { label: STATES[state], href: href({ state: '' }) },
    chamber && { label: chamber === 'senate' ? 'Senate' : 'House', href: href({ chamber: '' }) },
    party && { label: PARTY_NAME[party], href: href({ party: '' }) },
    statusParam && { label: statusParam === 'current' ? 'Current members' : statusParam === 'former' ? 'Former members' : 'Current and former', href: href({ current: '' }) },
  ].filter(Boolean) as Chip[];

  // The legislative fingerprint of the same scope: what these members sponsored.
  const fingerprint =
    congress >= FIRST_CONGRESS
      ? {
          href: withParams(`/fingerprint/${congress}`, { state, party, chamber }),
          label: state ? `${STATES[state]}’s fingerprint` : party ? `${PARTY_NAME[party]}’ fingerprint` : 'Legislative fingerprint',
        }
      : null;

  // An empty list: congress.gov has no one for this Congress yet.
  const nothingYet = data && !loaded.length ? notYet('members', congress, (c) => withParams('/members', { state, chamber, party, congress: c })) : null;

  return {
    notYet: nothingYet,
    state,
    chamber,
    party,
    status,
    q,
    congress,
    offset,
    pageSize: PAGE_SIZE,
    /** Who is counted, in words ('' while loading, on an error or for nobody). */
    intro: membersIntro({ count: served.filter((m) => !state || stateCode(m.state) === state).length, status, state, congress }),
    /** "Showing 1 to 50 of 537 members". */
    countText: membersCount(offset, PAGE_SIZE, list.length),
    loading,
    error,
    loaded,
    list,
    page,
    chamberOf,
    /** One per state map tile (STATE_GRID). */
    tiles,
    /** The list's members by party, largest first (all three, 0 included). */
    parties,
    partyCounts,
    chips,
    fingerprint,
    href,
    pageHref: (o: number) => href({ offset: o || '' }),
    clearHref: withParams('/members', { congress: base.congress }),
    setState: (s: string) => choose('state', s, state, { state: s }),
    setChamber: (c: string) => choose('chamber', c, chamber || 'all', { chamber: c === 'all' ? '' : c }),
    setParty: (p: string) => choose('party', p, party || 'all', { party: p === 'all' ? '' : p }),
    setStatus: (s: string) => choose('status', s, status, { current: currentParam(s) }),
    /** The name field's text; typing puts it in the address after a short pause. */
    search: typed.text,
    /** Send the field's text again if the address doesn't have it (a screen shown again). */
    resendSearch,
    setSearch: (text: string) => {
      trackText(text);
      setTyped((s) => ({ ...s, text }));
    },
    bio,
    setBio,
    /** Reload the list past the proxy's cache. */
    refresh: bump,
    refreshing,
    /** Open the member with the typed Bioguide ID. */
    goToBioguide: () => {
      if (bio.trim()) nav.push(memberHref(bio.trim().toUpperCase()));
    },
  };
}
