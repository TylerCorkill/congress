'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetMembersByStateCodeQuery } from '@congress/api/generated';
import type { MemberListItem } from '@congress/api/types';
import { useTrack, type FilterName } from '../analytics';
import { allPages, useAsync, useRefresh } from '../fetching';
import { FIRST_CONGRESS } from '../fingerprint';
import { currentCongress, congressFirstYear, ordinal, PAGE_SIZE, PARTY_NAME, partyKey, STATES } from '../format';
import { useNavigator } from '../nav';
import type { MemberStatus, MembersParams } from '../routeParams';
import { memberHref, withParams } from '../routes';
import { useAppDispatch } from '../store';
import type { Chip } from '../ui';

// /members?state=&chamber=&party=&current=&congress= (params from parseMembersParams): one
// list of members (#4 "Members"). With a state, its delegation (getMembersByStateCode, one
// page of up to 250); without, every member of the Congress (getMembersByCongressNumber,
// all pages). Neither endpoint filters by chamber or party, so those (and current/former
// in the Congress list) filter the loaded set here, and the list pages here too. The web
// view is apps/web/components/views/MembersView.tsx.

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

// ?current=true|false|all
const currentParam = (s: string) => (s === 'current' ? 'true' : s === 'former' ? 'false' : s);

export function useMembersView({ state, chamber, party, status: statusParam, congress, offset }: MembersParams) {
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const track = useTrack();
  // The "Go to Bioguide ID" field.
  const [bio, setBio] = useState('');
  // A past Congress's list would be mostly former members, so it shows everyone by default.
  const status: Exclude<MemberStatus, ''> = statusParam || (state || congress === currentCongress() ? 'current' : 'all');

  // A state's current delegation fits in one page (California: 54). currentMember=false
  // lists current and former members alike; "Former" is filtered below.
  const byState = useGetMembersByStateCodeQuery({ stateCode: state, currentMember: status === 'current', limit: 250 }, { skip: !state });
  // Pull to refresh (native): reload past the proxy's cache.
  const [refreshKey, bump] = useRefresh();
  const byCongress = useAsync(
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
    [congress, refreshKey],
    !state,
  );
  const loading = state ? byState.isFetching && !byState.data : byCongress.loading;
  const error = state ? byState.error : byCongress.error;
  const loaded = useMemo(() => ((state ? byState.data?.members : byCongress.data) || []) as MemberListItem[], [state, byState.data, byCongress.data]);

  // The chamber a row shows: in this Congress for the Congress list, else the latest.
  const chamberOf = (m: MemberListItem) => memberChamber(m, state ? undefined : congress);
  const list = useMemo(() => {
    const ch = (m: MemberListItem) => memberChamber(m, state ? undefined : congress);
    return loaded
      .filter((m) => (status === 'current' ? isCurrentMember(m) : status === 'former' ? !isCurrentMember(m) : true))
      .filter((m) => !chamber || ch(m).toLowerCase() === chamber)
      .filter((m) => !party || partyKey(m.partyName) === party)
      .sort((a, b) =>
        state ? ch(b).localeCompare(ch(a)) || (a.district || 0) - (b.district || 0) || String(a.name).localeCompare(String(b.name)) : String(a.name).localeCompare(String(b.name)),
      );
  }, [loaded, status, chamber, party, state, congress]);
  const page = list.slice(offset, offset + PAGE_SIZE);

  const base = { state, chamber, party, current: currentParam(statusParam), congress: congress === currentCongress() ? '' : congress };
  const href = (o: Record<string, unknown>) => withParams('/members', { ...base, ...o });
  const go = (o: Record<string, unknown>) => nav.push(href({ ...o, offset: '' }), { scroll: false });
  // Send `filter` before the address changes, unless the control already shows the value.
  const choose = (name: FilterName, value: string, shown: string, o: Record<string, unknown>) => {
    if (value !== shown) track('filter', { list: 'members', name });
    go(o);
  };

  const chips = [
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

  // A state's list is one page of up to 250: say so when congress.gov has more.
  const stateTotal = state ? (byState.data?.pagination?.count ?? 0) : 0;

  return {
    state,
    chamber,
    party,
    status,
    congress,
    offset,
    pageSize: PAGE_SIZE,
    eyebrow: state ? `${STATES[state]} delegation` : `${ordinal(congress)} Congress`,
    blurb: state ? 'Senators and representatives from this state.' : 'Everyone who served in this Congress. Pick a state for its delegation.',
    loading,
    error,
    loaded,
    list,
    page,
    chamberOf,
    chips,
    fingerprint,
    /** congress.gov lists more of the state's members than the one page loaded. */
    truncated: stateTotal > loaded.length ? { shown: loaded.length, total: stateTotal } : null,
    href,
    pageHref: (o: number) => href({ offset: o || '' }),
    clearHref: withParams('/members', { congress: base.congress }),
    setState: (s: string) => choose('state', s, state, { state: s }),
    setChamber: (c: string) => choose('chamber', c, chamber || 'all', { chamber: c === 'all' ? '' : c }),
    setParty: (p: string) => choose('party', p, party || 'all', { party: p === 'all' ? '' : p }),
    setStatus: (s: string) => choose('status', s, status, { current: currentParam(s) }),
    bio,
    setBio,
    /** Reload the list past the proxy's cache. */
    refresh: () => (state ? void byState.refetch() : bump()),
    refreshing: state ? byState.isFetching && !!byState.data : refreshKey > 0 && byCongress.loading,
    /** Open the member with the typed Bioguide ID. */
    goToBioguide: () => {
      if (bio.trim()) nav.push(memberHref(bio.trim().toUpperCase()));
    },
  };
}
