'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetMemberByBioguideIdQuery, useGetMemberCosponsoredLegislationQuery, useGetMemberSponsoredLegislationQuery } from '@congress/api/generated';
import type { MemberDetail, SponsoredItem } from '@congress/api/types';
import { useTrack } from '../analytics';
import { allPages, useAsync, useNow } from '../fetching';
import { areaOf, FIRST_CONGRESS, itemOf } from '../fingerprint';
import { ordinal, PAGE_SIZE, PARTY_NAME, partyKey, stateCode, STATES, type PartyKey } from '../format';
import { useNavigator } from '../nav';
import type { MemberParams, MemberTab } from '../routeParams';
import { withParams } from '../routes';
import { useAppDispatch, useDemoKey } from '../store';
import type { Crumb, LinkedGroup } from '../ui';

// A member's page (/member/{id}?tab=&offset=&fp=, params from parseMemberRoute): the
// member, their sponsored / cosponsored lists, and the legislative fingerprint of what they
// sponsored (useMemberFingerprint), whose tiles can swap the list for one policy area's
// bills. The web view is apps/web/components/views/MemberView.tsx.

export type { MemberParams, MemberTab } from '../routeParams';
type Term = NonNullable<MemberDetail['terms']>[number];
export type TermSpan = { chamber: string; district?: number; start?: number; end?: number; first?: number; last?: number };

// Consecutive terms in the same seat, merged: "Senate · 2009–present". Newest first.
export function termSpans(terms: Term[]): TermSpan[] {
  const spans: TermSpan[] = [];
  for (const t of [...terms].sort((a, b) => (a.startYear || 0) - (b.startYear || 0))) {
    const prev = spans[spans.length - 1];
    const chamber = /senate/i.test(t.chamber || '') ? 'Senate' : 'House';
    if (prev && prev.chamber === chamber && prev.district === t.district && prev.end != null && (t.startYear || 0) <= prev.end + 1) {
      prev.end = t.endYear;
      prev.last = t.congress ?? prev.last;
    } else spans.push({ chamber, district: t.district, start: t.startYear, end: t.endYear, first: t.congress, last: t.congress });
  }
  return spans.reverse();
}

// A fingerprint tile's bill list shows this many at a time.
export const FILTER_PAGE = 100;
// The career view loads the full sponsored list, up to this many 250-item pages.
const MAX_PAGES = 12;

/** The bill list a fingerprint tile picked, in place of the tab's own list. */
export type PickedList = { bills: SponsoredItem[]; note: string; shown: number };

export function useMember({ id, tab, offset, fp }: MemberParams) {
  const demoKey = useDemoKey();
  const nav = useNavigator();
  const track = useTrack();
  const memberQ = useGetMemberByBioguideIdQuery({ bioguideId: id });
  const page = { bioguideId: id, limit: PAGE_SIZE, offset };
  const sponsoredQ = useGetMemberSponsoredLegislationQuery(page, { skip: tab !== 'sponsored' });
  const cosponsoredQ = useGetMemberCosponsoredLegislationQuery(page, { skip: tab !== 'cosponsored' });
  const listQ = tab === 'sponsored' ? sponsoredQ : cosponsoredQ;
  // A fingerprint tile swaps the list for that policy area's bills.
  const [filtered, setFiltered] = useState<PickedList | null>(null);
  const [fpPick, setFpPick] = useState<string | null>(null);

  const m = memberQ.data?.member;
  const code = stateCode(m?.state);
  const crumbs: Crumb[] = [['Members', '/members'], ...(m?.state ? ([[m.state, withParams('/members', { state: code })]] as Crumb[]) : []), [id, null]];
  const tabHref = (t: MemberTab, o = 0, c = fp) => withParams(`/member/${id}`, { tab: t === 'sponsored' ? '' : t, offset: o || '', fp: c || '' });
  const clearPick = () => {
    setFiltered(null);
    setFpPick(null);
  };

  const status: 'loading' | 'error' | 'ready' = memberQ.isLoading ? 'loading' : memberQ.error || !m ? 'error' : 'ready';
  const base = {
    id,
    tab,
    offset,
    fp,
    demoKey,
    status,
    error: memberQ.error || 'Member not found.',
    crumbs,
    listQ,
    tabHref,
    pageSize: PAGE_SIZE,
    /** The fingerprint tile picked, and the list it swapped in. */
    fpPick,
    filtered,
    /** "Show N more" of a picked list. */
    showMore: () => setFiltered((f) => (f ? { ...f, shown: f.shown + FILTER_PAGE } : f)),
    clearPick,
    /** Pick a fingerprint tile (null: drop the pick). */
    pick: (key: string | null, list: SponsoredItem[], note: string) => {
      setFpPick(key);
      setFiltered(key ? { bills: list, note, shown: FILTER_PAGE } : null);
    },
    /** Switch the fingerprint to one Congress (0: the whole career). */
    setFingerprintCongress: (c: number) => {
      clearPick();
      nav.push(tabHref(tab, offset, c), { scroll: false });
    },
    setTab: (t: MemberTab) => {
      // A picked policy area shows as the Sponsored tab, whatever the address says.
      if (t !== (filtered ? 'sponsored' : tab)) track('tab', { page: 'member', tab: t });
      clearPick();
      nav.push(tabHref(t), { scroll: false });
    },
    /** Reload the member and the list past the proxy's cache (pull to refresh). */
    refresh: () => {
      void memberQ.refetch();
      if (!listQ.isUninitialized) void listQ.refetch();
    },
    refreshing: (memberQ.isFetching && !!memberQ.data) || (listQ.isFetching && !!listQ.data),
  };
  if (!m) return { ...base, member: null };

  const terms = m.terms || [];
  const last = [...terms].sort((a, b) => (a.startYear || 0) - (b.startYear || 0)).at(-1) || {};
  const senator = /senate/i.test(last.chamber || '');
  const chamberName = senator ? 'Senate' : 'House';
  const role = last.memberType || (senator ? 'Senator' : 'Representative');
  // Continuous service in the current chamber: walk back while the terms stay in it.
  const spans = termSpans(terms);
  const since = spans[0]?.chamber === chamberName ? spans[0].start : undefined;
  const party = m.partyHistory?.[m.partyHistory.length - 1]?.partyName || '';
  const listData = tab === 'sponsored' ? sponsoredQ.data?.sponsoredLegislation : cosponsoredQ.data?.cosponsoredLegislation;
  // Amendments come back with no bill type; leave them out of the bill list.
  const bills = (listData || []).filter((b) => b.type && b.number);
  const linked: LinkedGroup[] = [
    { section: 'Delegation', items: code ? [{ label: `Members from ${m.state}`, href: withParams('/members', { state: code }) }] : [] },
    {
      section: 'Leadership',
      items: (m.leadership || []).map((l) => ({ label: `${l.type}${l.congress ? ` · ${ordinal(l.congress)} Congress` : ''}${l.current ? ' (current)' : ''}` })),
    },
    {
      section: 'Party history',
      items: (m.partyHistory || []).map((p) => ({ label: `${p.partyName}${p.startYear ? ` since ${p.startYear}` : ''}` })),
    },
  ];

  return {
    ...base,
    member: {
      m,
      name: m.directOrderName || `${m.firstName} ${m.lastName}`,
      eyebrow: [role, m.state, m.currentMember ? 'Current member' : 'Former member'].filter(Boolean).join(' · '),
      photo: m.depiction?.imageUrl,
      stateCode: code,
      senator,
      chamberName,
      /** The latest term (district etc.). */
      last,
      since,
      party,
      partyKey: party ? partyKey(party) : null,
      spans,
      linked,
      addr: m.addressInformation,
      sponsoredCount: m.sponsoredLegislation?.count ?? 0,
      tabCounts: { sponsored: m.sponsoredLegislation?.count ?? 0, cosponsored: m.cosponsoredLegislation?.count ?? 0 } as Record<MemberTab, number>,
      bills,
      total: listQ.data?.pagination?.count ?? 0,
    },
  };
}

// Sponsored bills by policy area, where they stand, and when they were introduced: across
// the whole career (fp = 0, the default) or for one Congress. total sizes the load.
export function useMemberFingerprint({ id, total, state, party, fp }: { id: string; total: number; state: string; party: PartyKey | null; fp: number }) {
  const dispatch = useAppDispatch();
  // total counts amendments too; it only sizes the load, since allPages stops at the last page.
  const maxPages = Math.min(MAX_PAGES, Math.ceil(total / 250) + 1);
  const q = useAsync(
    (signal) =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMemberSponsoredLegislation.initiate({ bioguideId: id, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.sponsoredLegislation,
        { maxPages, signal },
      ).then((list) => ({ n: list.length, list: list.filter((b) => b.type && b.number) })),
    [id, maxPages],
  );
  const now = useNow();
  const all = useMemo(() => q.data?.list || [], [q.data]);
  const congresses = useMemo(() => [...new Set(all.map((b) => b.congress as number))].sort((a, b) => b - a), [all]);
  // Cut off only when the load hit the page cap short of the total: then the oldest
  // Congress we saw is incomplete, so leave it out.
  const loaded = q.data?.n ?? 0;
  const partial = loaded >= maxPages * 250 && loaded < total;
  const usable = partial && congresses.length > 1 ? congresses.slice(0, -1) : congresses;
  const congress = fp && usable.includes(fp) ? fp : null;

  const bills = congress == null ? all.filter((b) => usable.includes(b.congress as number)) : all.filter((b) => b.congress === congress);
  const oldest = usable[usable.length - 1];
  const span = usable.length > 1 ? `${ordinal(oldest)}–${ordinal(usable[0])}` : ordinal(oldest);
  const items = bills.map(itemOf);
  const nBills = `${bills.length.toLocaleString()} bills and resolutions`;
  let blurb = `${nBills} sponsored, by policy area. Click a tile to list its bills below.`;
  if (congress == null) {
    const laws = items.filter((b) => b.stage === 'Law').length;
    blurb =
      (partial
        ? `Partial: the most recent ${nBills} (${loaded.toLocaleString()} of ${total.toLocaleString()} sponsored items loaded, amendments included)`
        : `${nBills} sponsored`) +
      ` across ${usable.length} ${usable.length === 1 ? 'Congress' : 'congresses'}, by policy area.` +
      (laws ? ` ${laws.toLocaleString()} became law (${Math.max(1, Math.round((laws / bills.length) * 100))}%).` : '') +
      ' Click a tile to list its bills below.';
  }
  // The group fingerprints are per Congress: in the career view, compare with the newest.
  const fpCongress = congress ?? usable[0];
  const fpLink = (o: Record<string, unknown>) => withParams(`/fingerprint/${fpCongress}`, o);
  const stateLabel = STATES[state] || state;
  // The group fingerprints this member belongs to, in the same Congress.
  const compare =
    usable.length && fpCongress >= FIRST_CONGRESS && state
      ? {
          lead: congress == null ? `In the ${ordinal(fpCongress)} Congress, compare with ` : 'Compare with ',
          links: [
            { label: stateLabel, href: fpLink({ state }) },
            ...(party
              ? [
                  { label: `${stateLabel} ${PARTY_NAME[party]}`, href: fpLink({ state, party }) },
                  { label: `all ${PARTY_NAME[party]}`, href: fpLink({ party }) },
                ]
              : []),
            { label: `the whole ${ordinal(fpCongress)} Congress`, href: fpLink({}) },
          ],
        }
      : null;

  return {
    q,
    now,
    /** The congresses the career view covers, newest first. */
    usable,
    /** The Congress shown, or null for the whole career. */
    congress,
    oldest,
    span,
    items,
    blurb,
    compare,
    congressOptions: [{ id: 'all', label: `All congresses (${span})` }, ...usable.map((c) => ({ id: String(c), label: `${ordinal(c)} Congress` }))],
    /** A tile's bills and the note above them ("12 sponsored in the 118th Congress · Health"). */
    areaList: (area: string) => {
      const list = bills.filter((b) => areaOf(b) === area);
      return { list, note: `${list.length.toLocaleString()} sponsored ${congress == null ? `across all congresses (${span})` : `in the ${ordinal(congress)} Congress`} · ${area}` };
    },
  };
}
