'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetMemberByBioguideIdQuery, useGetMemberCosponsoredLegislationQuery, useGetMemberSponsoredLegislationQuery } from '@congress/api/generated';
import type { MemberDetail, SponsoredItem } from '@congress/api/types';
import { billListRow, withStatus, type BillLike } from '../bills';
import { allPages, useAsync, useNow } from '../fetching';
import { areaCounts, areaOf, FIRST_CONGRESS, itemOf, NO_AREA } from '../fingerprint';
import { ordinal, PAGE_SIZE, PARTY_NAME, partyKey, stateCode, STATES, type PartyKey } from '../format';
import { useNavigator } from '../nav';
import type { MemberParams, MemberTab } from '../routeParams';
import { withParams } from '../routes';
import { useAppDispatch, useDemoKey } from '../store';
import type { Crumb, LinkedGroup } from '../ui';
import { memberRole } from './memberWords';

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

// ---------- a member in words ----------

const startOf = (t: Term) => t.startYear || 0;
// An open term sorts after one that ended.
const endOf = (t: Term) => t.endYear ?? 9999;
const byStart = (a: Term, b: Term) => startOf(a) - startOf(b) || endOf(a) - endOf(b);
const chamberOf = (t: Term) => (/senate/i.test(t.chamber || '') ? ('Senate' as const) : ('House' as const));

/** The latest unbroken stretch in the latest chamber, whatever the districts. */
export function serviceStretch(terms: Term[]): { chamber: 'House' | 'Senate'; start?: number; end?: number } | undefined {
  let stretch: ReturnType<typeof serviceStretch>;
  for (const t of [...terms].sort(byStart)) {
    const chamber = chamberOf(t);
    if (stretch?.chamber === chamber && (stretch.end == null || (t.startYear || 0) <= stretch.end + 1)) stretch.end = t.endYear;
    else stretch = { chamber, start: t.startYear, end: t.endYear };
  }
  return stretch;
}

type PartyEntry = NonNullable<MemberDetail['partyHistory']>[number];
const partiesInOrder = (history: PartyEntry[] | undefined) => [...(history || [])].sort((a, b) => (a.startYear || 0) - (b.startYear || 0));
/** The party of the history entry that started last. */
export const latestParty = (history: PartyEntry[] | undefined) => partiesInOrder(history).at(-1)?.partyName || '';

// States with one seat. Montana had one until the 118th Congress.
const ONE_SEAT = new Set(['AK', 'DE', 'ND', 'SD', 'VT', 'WY']);
const atLarge = (code: string, district: number | undefined, congress: number | undefined) =>
  district === 0 || (district == null && (ONE_SEAT.has(code) || (code === 'MT' && !!congress && congress < 118)));

/** "Representative, Texas district 19", "Former delegate, Guam". */
export function seatLine(m: MemberDetail): string {
  const last = [...(m.terms || [])].sort(byStart).at(-1);
  const state = m.state || last?.stateName || '';
  const code = stateCode(state);
  const role = last ? memberRole(code, chamberOf(last)) : 'Member';
  const district = last?.district ?? m.district;
  let seat = state;
  if (role === 'Representative') {
    if (atLarge(code, district, last?.congress)) seat = `${state} at large`;
    else if (district) seat = `${state} district ${district}`;
  }
  const who = m.currentMember ? role : `Former ${role.toLowerCase()}`;
  return state ? `${who}, ${seat}` : who;
}

/** "Republican, in the House since 2017"; a former member's gives the years served. */
export function serviceLine(m: MemberDetail): string {
  const party = latestParty(m.partyHistory);
  const s = serviceStretch(m.terms || []);
  let served = '';
  if (s?.start) {
    if (m.currentMember) served = `in the ${s.chamber} since ${s.start}`;
    else {
      const years = !s.end ? '' : s.end === s.start ? ` in ${s.start}` : ` from ${s.start} to ${s.end}`;
      served = `served in the ${s.chamber}${years}`;
    }
  }
  if (!party) return served.charAt(0).toUpperCase() + served.slice(1);
  return served ? `${party}, ${served}` : party;
}

export type MemberFact = { label: string; value: string; href?: string };

/** The "At a glance" facts, each left out when there is no value. */
export function memberFacts(m: MemberDetail): MemberFact[] {
  const code = stateCode(m.state);
  const parties = partiesInOrder(m.partyHistory).filter((p) => p.partyName);
  const posts = [...(m.leadership || [])]
    .sort((a, b) => (b.congress || 0) - (a.congress || 0))
    .flatMap((l) => (l.type ? [l.congress ? `${l.type}, ${ordinal(l.congress)} Congress` : l.type] : []));
  const phone = m.addressInformation?.phoneNumber;
  const site = m.officialWebsiteUrl;
  const fact = (label: string, value: string | undefined, href?: string): MemberFact[] => (value ? [{ label, value, ...(href ? { href } : {}) }] : []);
  return [
    ...fact('Party', latestParty(m.partyHistory)),
    ...fact('Born', m.birthYear),
    ...fact('Died', m.deathYear),
    ...fact('Office', m.addressInformation?.officeAddress),
    ...fact('Phone', phone, `tel:${phone?.replace(/[^\d+]/g, '')}`),
    ...fact('Website', site?.replace(/^https?:\/\//, '').replace(/\/$/, ''), site),
    ...(code ? fact('Delegation', `Members from ${m.state}`, withParams('/members', { state: code })) : []),
    ...fact('Leadership', posts.join('; ')),
    ...(parties.length > 1 ? fact('Party history', parties.map((p) => (p.startYear ? `${p.partyName} since ${p.startYear}` : p.partyName)).join('; ')) : []),
  ];
}

export type TermRow = {
  /** "2017 to 2023", "2017 to present". */
  years: string;
  /** "115th to 117th Congress". */
  congresses: string;
  /** Set only for a member who served in both chambers. */
  chamber?: 'House' | 'Senate';
  /** "District 19" or "At large", set only when the House rows differ. */
  district?: string;
};

/** The Terms frame's rows, newest first (termSpans, in words). */
export function termRows(m: MemberDetail): TermRow[] {
  const spans = termSpans(m.terms || []);
  const code = stateCode(m.state);
  const both = new Set(spans.map((s) => s.chamber)).size > 1;
  const districts = new Set(spans.filter((s) => s.chamber === 'House').map((s) => s.district)).size > 1;
  return spans.map((s, i) => {
    const end = s.end ?? (i === 0 && m.currentMember ? 'present' : undefined);
    const years = s.start && end && end !== s.start ? `${s.start} to ${end}` : String(s.start || s.end || '');
    const congresses = !s.first ? '' : s.last === s.first ? `${ordinal(s.first)} Congress` : `${ordinal(s.first)} to ${ordinal(s.last!)} Congress`;
    const district = s.chamber !== 'House' || !districts ? '' : atLarge(code, s.district, s.first) ? 'At large' : s.district ? `District ${s.district}` : '';
    return { years, congresses, ...(both ? { chamber: s.chamber as 'House' | 'Senate' } : {}), ...(district ? { district } : {}) };
  });
}

/** The Terms rows as labelled facts: the years, then the chamber, district and Congresses. */
export const termFacts = (rows: TermRow[]) =>
  rows.map((r) => ({ label: r.years, value: [r.chamber, r.district, r.congresses].filter(Boolean).join(', ') || r.years }));

// ---------- the subjects' words ----------

/** How many subjects a page shows before "Show all subjects". */
export const SUBJECTS_SHOWN = 12;
export type SubjectBar = { label: string; count: number };

const num = (n: number) => n.toLocaleString('en-US');
const measures = (n: number) => (n === 1 ? '1 bill or resolution' : `${num(n)} bills and resolutions`);

/** "in the 119th Congress", or "from the 115th to the 119th Congress" (congresses newest first). */
const during = (congresses: number[]) =>
  congresses.length > 1 ? `from the ${ordinal(congresses[congresses.length - 1])} to the ${ordinal(congresses[0])} Congress` : `in the ${ordinal(congresses[0])} Congress`;

type NoteSource = {
  total: number;
  /** The Congresses counted, newest first: one for a chosen Congress. */
  congresses: number[];
  /** The whole career was too long to load. */
  partial: boolean;
  laws: number;
  subjects: number;
  noArea: number;
};

/** The note under the subjects' heading. allShown: every subject is open, so none are left to mention. */
export function subjectsNote({ total, congresses, partial, laws, subjects, noArea }: NoteSource, allShown = false): string {
  if (!total) return '';
  const career = congresses.length > 1;
  const counted = partial
    ? [`The most recent ${measures(total)}, ${during(congresses)}, by policy area.`, 'Older ones are not counted.']
    : [`${measures(total)} introduced ${during(congresses)}, by policy area.`];
  return [
    ...counted,
    ...((career || partial) && laws ? [`${num(laws)} became law (${Math.max(1, Math.round((laws / total) * 100))}%).`] : []),
    ...(!allShown && subjects > SUBJECTS_SHOWN ? [`Showing the twelve largest of ${num(subjects)} policy areas.`] : []),
    ...(noArea ? [`${num(noArea)} ${noArea === 1 ? 'has' : 'have'} no policy area yet.`] : []),
  ].join(' ');
}

/** The note above one subject's bills; area may be NO_AREA. */
export const subjectListNote = (area: string, count: number, congresses: number[]) =>
  `${measures(count)} ${area === NO_AREA ? 'with no policy area yet,' : `on ${area}`} ${during(congresses)}.`;

// A fingerprint tile's bill list shows this many at a time.
export const FILTER_PAGE = 100;
// The career view loads the full sponsored list, up to this many 250-item pages.
const MAX_PAGES = 12;

/** The bill list a fingerprint tile picked, in place of the tab's own list. */
export type PickedList = { bills: SponsoredItem[]; note: string; shown: number };

export function useMember({ id, tab, offset, fp }: MemberParams) {
  const demoKey = useDemoKey();
  const nav = useNavigator();
  const memberQ = useGetMemberByBioguideIdQuery({ bioguideId: id });
  const page = { bioguideId: id, limit: PAGE_SIZE, offset };
  const sponsoredQ = useGetMemberSponsoredLegislationQuery(page, { skip: tab !== 'sponsored' });
  const cosponsoredQ = useGetMemberCosponsoredLegislationQuery(page, { skip: tab !== 'cosponsored' });
  const listQ = tab === 'sponsored' ? sponsoredQ : cosponsoredQ;
  // A policy area's bar swaps the list for that area's bills.
  const [picked, setPicked] = useState<(PickedList & { key: string; tab: MemberTab; fp: number }) | null>(null);
  // It goes with the tab or the Congress it was counted in, however those change (Back, a
  // link): otherwise the list would not match the bar. Set while rendering, as React asks.
  if (picked && (picked.tab !== tab || picked.fp !== fp)) setPicked(null);
  const filtered: PickedList | null = picked && { bills: picked.bills, note: picked.note, shown: picked.shown };
  const fpPick = picked?.key ?? null;
  const now = useNow();
  const withWords = (list: SponsoredItem[]) => list.map((b) => withStatus(b as SponsoredItem & BillLike));
  const rowsOf = (list: ReturnType<typeof withWords>) => list.map((b) => billListRow(b, now));

  const m = memberQ.data?.member;
  const code = stateCode(m?.state);
  const crumbs: Crumb[] = [['Members', '/members'], ...(m?.state ? ([[m.state, withParams('/members', { state: code })]] as Crumb[]) : []), [id, null]];
  const tabHref = (t: MemberTab, o = 0, c = fp) => withParams(`/member/${id}`, { tab: t === 'sponsored' ? '' : t, offset: o || '', fp: c || '' });
  const clearPick = () => setPicked(null);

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
    filtered: filtered && (() => {
      const bills = withWords(filtered.bills);
      return { ...filtered, bills, rows: rowsOf(bills) };
    })(),
    /** "Show N more" of a picked list. */
    showMore: () => setPicked((f) => (f ? { ...f, shown: f.shown + FILTER_PAGE } : f)),
    clearPick,
    /** Pick a fingerprint tile (null: drop the pick). */
    pick: (key: string | null, list: SponsoredItem[], note: string) => {
      setPicked(key ? { key, tab, fp, bills: list, note, shown: FILTER_PAGE } : null);
    },
    /** Switch the fingerprint to one Congress (0: the whole career). */
    setFingerprintCongress: (c: number) => {
      clearPick();
      nav.push(tabHref(tab, offset, c), { scroll: false });
    },
    setTab: (t: MemberTab) => {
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
  const last = [...terms].sort(byStart).at(-1) || {};
  const senator = /senate/i.test(last.chamber || '');
  const chamberName = senator ? 'Senate' : 'House';
  const role = last.memberType || (senator ? 'Senator' : 'Representative');
  const spans = termSpans(terms);
  const since = serviceStretch(terms)?.start;
  const party = latestParty(m.partyHistory);
  const listData = tab === 'sponsored' ? sponsoredQ.data?.sponsoredLegislation : cosponsoredQ.data?.cosponsoredLegislation;
  // Amendments come back with no bill type; leave them out of the bill list.
  const bills = withWords((listData || []).filter((b) => b.type && b.number));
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
      /** In words: above the name, below it, the "At a glance" facts and the Terms rows. */
      seat: seatLine(m),
      service: serviceLine(m),
      facts: memberFacts(m),
      terms: termRows(m),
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
      /** The tab's list as rows (billListRow). */
      rows: rowsOf(bills),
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

  const subjects: SubjectBar[] = areaCounts(items)
    .filter(([area]) => area !== NO_AREA)
    .map(([label, c]) => ({ label, count: c.n }));
  // The Congresses in this scope, newest first.
  const counted = congress == null ? usable : [congress];
  const areaBills = (area: string) => bills.filter((b) => areaOf(b) === area);
  const noArea = areaBills(NO_AREA);
  const note: NoteSource = {
    total: bills.length,
    congresses: counted,
    partial: congress == null && partial,
    laws: items.filter((b) => b.stage === 'Law').length,
    subjects: subjects.length,
    noArea: noArea.length,
  };

  return {
    q,
    now,
    /** A bar for every policy area in this scope, largest first. */
    subjects,
    /** The bills that have no policy area yet (not a bar), and the note above their list. */
    noArea: { count: noArea.length, list: noArea, listNote: subjectListNote(NO_AREA, noArea.length, counted) },
    /** The note under the heading, with the rest of the subjects closed, and open. */
    note: subjectsNote(note),
    noteAll: subjectsNote(note, true),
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
      const list = areaBills(area);
      return {
        list,
        note: `${list.length.toLocaleString()} sponsored ${congress == null ? `across all congresses (${span})` : `in the ${ordinal(congress)} Congress`} · ${area}`,
        /** The new page's words for the same list. */
        listNote: subjectListNote(area, list.length, counted),
      };
    },
  };
}
