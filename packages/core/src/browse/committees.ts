'use client';

import { useMemo } from 'react';
import { skipToken } from '@reduxjs/toolkit/query';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useNow, usePooledDetails, useRefresh } from '../fetching';
import { currentCongress, dateTime, day, decoded, join, lc, legLabel, ordinal, safeUrl, titleCase, uniqBy } from '../format';
import type { MeetingChamber } from '../routeParams';
import { apiHref, collectionHref, legHref, withParams } from '../routes';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import type { Tag } from '../ui';
import {
  addressLine,
  chamberName,
  committeeSentence,
  fullDate,
  hearingDates,
  hearingSentence,
  meetingPlace,
  meetingSentence,
  meetingWhen,
  printSentence,
  readLinks,
  reportSentence,
} from './committeeSentences';
import { houseCommRows, nominationRows, reportRows, senateCommRows, shortDate } from './collections';
import {
  committeeItems,
  congressCrumb,
  legItems,
  opts,
  refetchAll,
  run,
  sectionCrumbs,
  sub0,
  textFormats,
  treatyItems,
  type Chamber,
  type Fact,
  type RecordGroup,
  type RecordLink,
} from './details';
import { meetingStatusTag, type RowConfig } from './rows';

// The Committees section's detail pages: /committee/{chamber}/{code},
// /committee-report/{c}/{type}/{n}, /committee-print/{c}/{chamber}/{jacket},
// /committee-meeting/{c}/{chamber}/{id} and /hearing/{c}/{chamber}/{jacket}. Web views:
// apps/web/components/browse/details/committees.tsx.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// The collection lists have no "joint" filter.
const chamberFilter = (chamber: MeetingChamber) => (chamber === 'joint' || chamber === 'nochamber' ? {} : { chamber });

type CommitteeBillItem = NonNullable<NonNullable<G.GetCommitteeBillsApiResponse['committee-bills']>['bills']>[number];
export const committeeBillRows: RowConfig<CommitteeBillItem, G.GetBillApiResponse> = {
  keyOf: (b) => `${b.congress}-${lc(b.type)}-${b.number}`,
  enrich: (b) => (d) => run(d, api.endpoints.getBill.initiate({ congress: Number(b.congress), billType: lc(b.type) as 'hr', billNumber: Number(b.number) }, opts())),
  row: (b, d) => ({
    href: legHref(b.congress, b.type, b.number),
    num: legLabel(b.type, b.number),
    title: d?.bill?.title,
    line: b.congress ? `${ordinal(Number(b.congress))} Congress` : undefined,
    status: b.relationshipType,
    date: shortDate(b.actionDate),
    meta: join(b.relationshipType, b.actionDate && day(b.actionDate), `${ordinal(Number(b.congress))} Congress`),
  }),
};

export type CommitteeTab = 'bills' | 'reports' | 'nominations' | 'communications';
type Page = { items: never[]; total: number };

// One tab of a committee's records: its rows, how to fetch a page, and whether the API
// lists it oldest first (then SubList pages back from the end).
export function committeeSubList(tab: CommitteeTab, chamber: Chamber, code: string, n = 0) {
  const base = { chamber, committeeCode: code };
  const fetchers: Record<CommitteeTab, (d: AppDispatch, offset: number, limit: number) => Promise<Page>> = {
    bills: async (d, offset, limit) => {
      const r = await run<G.GetCommitteeBillsApiResponse>(d, api.endpoints.getCommitteeBills.initiate({ ...base, offset, limit }, opts(n)));
      return { items: (r['committee-bills']?.bills || []) as never[], total: r.pagination?.count ?? 0 };
    },
    reports: async (d, offset, limit) => {
      const r = await run<G.GetCommitteeReportsByCommitteeApiResponse>(d, api.endpoints.getCommitteeReportsByCommittee.initiate({ ...base, offset, limit }, opts(n)));
      return { items: (r.reports || []) as never[], total: r.pagination?.count ?? 0 };
    },
    nominations: async (d, offset, limit) => {
      const r = await run<G.GetCommitteeNominationsApiResponse>(d, api.endpoints.getCommitteeNominations.initiate({ ...base, offset, limit }, opts(n)));
      return { items: (r.nominations || []) as never[], total: r.pagination?.count ?? 0 };
    },
    communications: async (d, offset, limit) => {
      if (chamber === 'senate') {
        const r = await run<G.GetCommitteeSenateCommunicationsApiResponse>(d, api.endpoints.getCommitteeSenateCommunications.initiate({ ...base, offset, limit }, opts(n)));
        return { items: (r.senateCommunications || []) as never[], total: r.pagination?.count ?? 0 };
      }
      const r = await run<G.GetCommitteeHouseCommunicationsApiResponse>(d, api.endpoints.getCommitteeHouseCommunications.initiate({ ...base, offset, limit }, opts(n)));
      return { items: (r.houseCommunications || []) as never[], total: r.pagination?.count ?? 0 };
    },
  };
  const cfg = {
    bills: committeeBillRows,
    reports: reportRows,
    nominations: nominationRows,
    communications: chamber === 'senate' ? senateCommRows : houseCommRows,
  }[tab] as RowConfig<never, unknown>;
  return { cfg, fetchPage: fetchers[tab], oldestFirst: tab !== 'nominations', deps: [chamber, code], refresh: n };
}

export function useCommittee({ chamber, code, tab: tabParam }: { chamber: Chamber; code: string; tab: string }) {
  const [n, bump] = useRefresh();
  const now = useNow();
  const q = G.useGetCommitteeByChamberAndCodeQuery({ chamber, committeeCode: code });
  const c = q.data?.committee;
  const m = useMemo(() => {
    if (!c) return undefined;
    const hist = byStart(c.history);
    const name = committeeName(c) || code.toUpperCase();
    const established = hist[hist.length - 1]?.startDate;
    const former = hist.slice(1).filter((h) => historyName(h) !== name);
    const type = c.type || hist[0]?.committeeTypeCode;
    const Chamber = cap(chamber);
    const tabs = (
      [
        ['bills', 'Bills', c.bills?.count],
        ['reports', 'Reports', c.reports?.count],
        ['nominations', 'Nominations', c.nominations?.count],
        ['communications', 'Communications', c.communications?.count],
      ] as [CommitteeTab, string, number | undefined][]
    )
      .filter(([, , k]) => k)
      .map(([key, label, count]) => ({ key, label, count: count! }));
    const tab = tabs.find((t) => t.key === tabParam)?.key || tabs[0]?.key;
    // The meetings, hearings and prints lists filter by chamber, not by committee.
    const who = chamber === 'joint' ? 'All' : Chamber;
    const linked: RecordGroup[] = [
      ...(c.parent ? [{ section: 'Parent committee', items: [{ label: c.parent.name || '', href: apiHref(c.parent.url) }] }] : []),
      {
        section: 'Meetings and hearings',
        items: [
          { label: `${who} committee meetings, ${ordinal(currentCongress())} Congress`, href: collectionHref('meetings', chamberFilter(chamber)) },
          { label: `${who} published hearings`, href: collectionHref('hearings', chamberFilter(chamber)) },
        ],
      },
      { section: 'Prints', items: [{ label: `${who} committee prints`, href: collectionHref('prints', chamberFilter(chamber)) }] },
    ];
    const dated = hist.filter((h) => h.startDate);
    const start = dated[dated.length - 1]?.startDate;
    const subcommittee = !!c.parent || /subcommittee/i.test(type || '');
    const isFormer = c.isCurrent === false;
    const website = safeUrl((c as { committeeWebsiteUrl?: string }).committeeWebsiteUrl);
    const host = website?.replace(/^https?:\/\/(?:www\.)?/i, '').split(/[/?#]/)[0];
    const counts = (
      [
        ['bills', 'Bills referred', c.bills?.count],
        ['communications', 'Communications', c.communications?.count],
        ['nominations', 'Nominations', c.nominations?.count],
        ['reports', 'Reports', c.reports?.count],
      ] as [CommitteeTab, string, number | undefined][]
    ).flatMap(([key, label, count]) => (count ? [{ key, label, count }] : []));
    return {
      c,
      bandLabel: `${Chamber} ${subcommittee ? 'subcommittee' : 'committee'}`,
      sentence: committeeSentence({ type, subcommittee, parent: c.parent?.name, former: isFormer, start, end: (dated[0] || hist[0])?.endDate }, new Date(now)),
      counts,
      glance: glanceRows([
        { label: 'Chamber', value: Chamber },
        { label: 'Type', value: type },
        // "Since" would read as still sitting.
        { label: isFormer ? 'Established' : 'Since', value: start?.slice(0, 4) },
        { label: 'Website', value: host, links: host ? [{ label: host, href: website }] : undefined },
        { label: 'Establishing authority', value: hist[0]?.establishingAuthority },
      ]),
      formerNames: former.flatMap((h) => {
        const was = historyName(h);
        const from = fullDate(h.startDate);
        const to = fullDate(h.endDate);
        return was ? [{ name: was, dates: from && to ? `${from} – ${to}` : from ? `from ${from}` : to ? `until ${to}` : '' }] : [];
      }),
      newestNote: 'Newest first.',
      subcommitteesNote: 'Current and past.',
      crumbs: sectionCrumbs('committees', [[Chamber, collectionHref('committees', { chamber })], [code, null]]),
      eyebrow: join(Chamber, type && (/committee/i.test(type) ? type : `${type} committee`)),
      former: c.isCurrent === false,
      title: name,
      parent: c.parent ? { label: c.parent.name || '', href: apiHref(c.parent.url) || '#' } : null,
      website: (c as { committeeWebsiteUrl?: string }).committeeWebsiteUrl,
      subcommittees: (c.subcommittees || []).map((s) => ({ key: String(s.systemCode), label: s.name || '', href: apiHref(s.url) })),
      about: {
        established: established ? day(established) : '',
        authority: hist[0]?.establishingAuthority || '',
        formerNames: former.map((h) => ({ name: h.officialName || h.libraryOfCongressName || '', dates: `${day(h.startDate)}${h.endDate ? ' – ' + day(h.endDate) : ' – present'}` })),
      },
      linked,
      tabs,
      tab,
      apiPath: `committee/${chamber}/${code}`,
    };
  }, [c, chamber, code, tabParam, now]);
  return {
    q,
    m,
    n,
    hrefFor: (t: string, o = 0) => withParams(`/committee/${chamber}/${code}`, { tab: t, offset: o || '' }),
    oldestNote: 'Newest first · paged back from the end, the API lists oldest first',
    empty: 'congress.gov lists no bills, reports, nominations or communications for this committee.',
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q);
    },
  };
}

// ---------- what the five record pages share ----------

/** A row of a record page's "At a glance" frame. With `links`, draw those in place of `value`. */
export type GlanceFact = { label: string; value: string; links?: { label: string; href: string | null }[] };
type GlanceRow = { label: string; value: string | number | false | null | undefined; links?: GlanceFact['links'] };
const glanceRows = (rows: GlanceRow[]): GlanceFact[] => rows.flatMap(({ value, ...r }) => (value ? [{ ...r, value: String(value) }] : []));
// "Committee: Rules", or "Committees" when there are several, each linked.
const committeeFact = (list: CommitteeNameRef[]): GlanceRow => {
  const links = committeeItems(list).map(({ label, href }) => ({ label, href: href ?? null }));
  return { label: links.length > 1 ? 'Committees' : 'Committee', value: links.map((l) => l.label).join(', '), ...(links.length ? { links } : {}) };
};

/** Where a meeting or a report page says it has none. */
export const NO_DOCUMENTS = 'No documents have been posted for this meeting.';
export const NO_VIDEO = 'No video has been posted for this meeting.';
export const NO_RECORD_TEXT = 'No text has been published for this record yet.';

type CommitteeNameRef = { url?: string; name?: string; systemCode?: string };
type History = NonNullable<NonNullable<G.GetCommitteeByChamberAndCodeApiResponse['committee']>['history']>;
// Newest first (undated entries last), and the name the newest entry gives.
const byStart = (history: History = []) => [...history].sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
const historyName = (h?: History[number]) => h?.officialName || h?.libraryOfCongressName;
const committeeName = (c: NonNullable<G.GetCommitteeByChamberAndCodeApiResponse['committee']>) => historyName(byStart(c.history)[0]) || (c as { name?: string }).name;

/** The request for a committee a record cites by code alone; null: there isn't one to make. */
export function committeeArg(c: CommitteeNameRef): { chamber: Chamber; committeeCode: string } | null {
  const m = /\/committee\/(house|senate|joint)\/([a-z0-9]+)/i.exec(c.url || '');
  if (m) return { chamber: m[1]!.toLowerCase() as Chamber, committeeCode: m[2]!.toLowerCase() };
  const code = lc(c.systemCode);
  const chamber = ({ h: 'house', s: 'senate', j: 'joint' } as const)[code.charAt(0) as 'h'];
  return chamber ? { chamber, committeeCode: code } : null;
}

// The list with the names a meeting left out, looked up from each committee's record. Until
// one is in (and always with the demo key) the committee keeps its code.
function useCommitteeNames<C extends CommitteeNameRef>(list: C[] | undefined): C[] {
  const dispatch = useAppDispatch();
  const demo = useDemoKey();
  const keyOf = (c: C) => committeeArg(c)?.committeeCode ?? null;
  const names = usePooledDetails(
    (list || []).filter((c) => !c.name && keyOf(c)),
    keyOf,
    async (c) => committeeName((await run<G.GetCommitteeByChamberAndCodeApiResponse>(dispatch, api.endpoints.getCommitteeByChamberAndCode.initiate(committeeArg(c)!, sub0))).committee!),
    !demo,
  );
  return useMemo(() => (list || []).map((c) => (c.name ? c : { ...c, name: names.get(committeeArg(c)?.committeeCode ?? '') || undefined })), [list, names]);
}

// ---------- committee report & print ----------

const REPORT_PATH: Record<string, string> = { hrpt: 'house-report', srpt: 'senate-report', erpt: 'executive-report' };

/** A record's text links (only the http(s) ones); none: "No text has been published". */
export type TextLink = { url?: string; type?: string; label?: string };
export const shownText = (list: TextLink[]) => list.filter((f) => safeUrl(f.url));

/** One part of a report published in parts: parts can come from different committees. */
export type ReportPart = { key: string; label: string; committees: RecordLink[]; date: string };
/** A row of "What it covers": a related bill (with its own title once loaded) or treaty. */
export type Covered = { key: string; label: string; title?: string; href: string | null };

const REPORT_CHAMBER: Record<string, string> = { hrpt: 'House', srpt: 'Senate', erpt: 'Executive' };
type ReportBill = { congress?: number; type?: string; number?: string; url?: string };
const billKey = (b: ReportBill) => `${b.congress}-${lc(b.type)}-${b.number}`;

export function useReport({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const arg = { congress, reportType: type, reportNumber: number };
  const q = G.useGetCommitteeReportByCongressTypeAndNumberQuery(arg);
  const text = G.useGetCommitteeReportTextQuery(arg);
  const now = useNow();
  const parts = q.data?.committeeReports || [];
  const r = parts[0];
  const dispatch = useAppDispatch();
  const demo = useDemoKey();
  const bills = uniqBy(parts.flatMap((p) => p.associatedBill || []), billKey);
  const titles = usePooledDetails(
    bills,
    billKey,
    async (b) => (await run<G.GetBillApiResponse>(dispatch, api.endpoints.getBill.initiate({ congress: Number(b.congress), billType: lc(b.type) as 'hr', billNumber: Number(b.number) }, sub0))).bill?.title,
    !demo,
  );
  const covers: Covered[] = [
    ...bills.map((b) => ({ key: billKey(b), label: legLabel(b.type, b.number), title: titles.get(billKey(b)) || undefined, href: apiHref(b.url) || legHref(b.congress, b.type, b.number) })),
    ...uniqBy(treatyItems(parts.flatMap((p) => (p as { associatedTreaties?: [] }).associatedTreaties || [])), (t) => t.label).map((t) => ({ key: t.label, label: t.label, href: t.href as string | null })),
  ];
  const m = useMemo(() => {
    if (!r) return undefined;
    const all = q.data!.committeeReports!;
    const facts: Fact[] = [
      { k: 'Chamber', v: chamberName(r.chamber) },
      { k: 'Issued', v: day(r.issueDate) },
      { k: 'Session', v: r.sessionNumber },
      { k: 'Parts', v: all.length > 1 ? all.length : null },
    ];
    const linked: RecordGroup[] = [
      { section: 'Associated legislation', items: legItems(r.associatedBill) },
      { section: 'Associated treaties', items: treatyItems(r.associatedTreaties as never) },
      { section: 'Committees', items: committeeItems(r.committees) },
    ];
    const sorted = [...all].sort((a, b) => Number(a.part) - Number(b.part));
    const committees = uniqBy(sorted.flatMap((p) => p.committees || []), (c) => c.systemCode || c.name);
    const issued = uniqBy(sorted.map((p) => fullDate(p.issueDate)).filter(Boolean), (d) => d);
    const conference = sorted.some((p) => p.isConferenceReport);
    const reportParts: ReportPart[] =
      all.length > 1
        ? sorted.map((p, i) => ({ key: String(p.part ?? i), label: `Part ${p.part ?? i + 1}`, committees: committeeItems(p.committees), date: fullDate(p.issueDate) }))
        : [];
    return {
      r,
      bandLabel: `${REPORT_CHAMBER[type] || 'House'} Report ${congress}-${number}`,
      heading: titleCase(r.title || r.citation || `Report ${number}`),
      sentence: reportSentence(
        { committees: committees.flatMap((c) => (c.name ? [c.name] : [])), issued: r.issueDate, parts: all.length, conference },
        new Date(now),
      ),
      glance: glanceRows([
        { label: 'Chamber', value: chamberName(r.chamber) },
        { label: 'Issued', value: issued.join('; ') },
        committeeFact(committees),
        { label: 'Congress', value: r.congress && ordinal(r.congress) },
      ]),
      parts: reportParts,
      crumbs: sectionCrumbs('reports', [congressCrumb('reports', congress), [r.citation || `Report ${number}`, null]]),
      eyebrow: `${r.citation} · ${ordinal(congress)} Congress`,
      conference: !!r.isConferenceReport,
      title: r.title || r.citation || '',
      site: `https://www.congress.gov/congressional-report/${ordinal(congress)}-congress/${REPORT_PATH[type] || 'house-report'}/${number}`,
      facts,
      linked,
      apiPath: `committee-report/${congress}/${type}/${number}`,
    };
  }, [r, q.data, congress, type, number, now]);
  const textList: TextLink[] = textFormats(text.data?.text).map((f) => ({ ...f, label: f.isErrata === 'Y' ? `${f.type} (errata)` : f.type }));
  const read = readLinks(textFormats(text.data?.text));
  return { q, m, covers, text, textList, readLinks: read, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, text) };
}

export function usePrint({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const arg = { congress, chamber, jacketNumber: jacket };
  const q = G.useGetCommitteePrintByCongressChamberAndJacketNumberQuery(arg);
  const text = G.useGetCommitteePrintTextQuery(arg);
  const p = q.data?.committeePrint?.[0];
  const m = useMemo(() => {
    if (!p) return undefined;
    const house = chamberName(p.chamber) || chamberName(chamber);
    return {
      p,
      bandLabel: [house, 'Committee Print', p.number].filter(Boolean).join(' '),
      heading: titleCase(p.title || `Jacket ${jacket}`),
      sentence: printSentence({ chamber: p.chamber, congress: p.congress ? ordinal(p.congress) : '' }),
      glance: glanceRows([
        { label: 'Chamber', value: chamberName(p.chamber) },
        { label: 'Print number', value: p.number },
        { label: 'Jacket', value: jacket },
        { label: 'Congress', value: ordinal(congress) },
      ]),
      crumbs: sectionCrumbs('prints', [congressCrumb('prints', congress), [p.citation ? `CP ${p.citation}` : `Jacket ${jacket}`, null]]),
      eyebrow: join(p.citation ? `Committee print ${p.citation}` : 'Committee print', chamberName(p.chamber), `${ordinal(congress)} Congress`),
      title: p.title || `Jacket ${jacket}`,
      facts: [
        { k: 'Chamber', v: chamberName(p.chamber) },
        { k: 'Print number', v: p.number },
        { k: 'Jacket', v: jacket },
      ] as Fact[],
      linked: [
        { section: 'Associated legislation', items: legItems(p.associatedBills) },
        { section: 'Committees', items: committeeItems(p.committees) },
      ] as RecordGroup[],
      apiPath: `committee-print/${congress}/${chamber}/${jacket}`,
    };
  }, [p, congress, chamber, jacket]);
  const textList: TextLink[] = textFormats(text.data?.text);
  const read = readLinks(textFormats(text.data?.text));
  return { q, m, text, textList, readLinks: read, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, text) };
}

/** A row of a print's "Other prints". */
export type OtherPrint = { key: string; href: string; number: string; title?: string; meta: string };
type PrintItem = NonNullable<G.GetCommitteePrintsByCongressApiResponse['committeePrints']>[number];
const OTHER_PRINTS = 6;

/**
 * Up to six other prints of the same Congress, either chamber, in the list's order: one list
 * request and one per print. Empty while loading, on failure and with the demo key, so the
 * page leaves the section out and never waits for it.
 */
export function useOtherPrints({ congress, jacket }: { congress: number; jacket: number }): OtherPrint[] {
  const dispatch = useAppDispatch();
  const demo = useDemoKey();
  const q = G.useGetCommitteePrintsByCongressQuery(demo ? skipToken : { congress, limit: OTHER_PRINTS + 1 });
  const others = (q.currentData?.committeePrints || [])
    .filter((x) => x.jacketNumber && x.jacketNumber !== jacket && /^(house|senate|joint)$/i.test(x.chamber || ''))
    .slice(0, OTHER_PRINTS);
  const keyOf = (x: PrintItem) => `${lc(x.chamber)}-${x.jacketNumber}`;
  const details = usePooledDetails(
    others,
    keyOf,
    async (x) =>
      (await run<G.GetCommitteePrintByCongressChamberAndJacketNumberApiResponse>(
        dispatch,
        api.endpoints.getCommitteePrintByCongressChamberAndJacketNumber.initiate({ congress, chamber: lc(x.chamber) as Chamber, jacketNumber: x.jacketNumber! }, sub0),
      )).committeePrint?.[0],
  );
  // All at once: rows don't arrive and rename one at a time.
  if (!others.every((x) => details.has(keyOf(x)))) return [];
  return others.map((x) => {
    const d = details.get(keyOf(x));
    return {
      key: keyOf(x),
      href: `/committee-print/${congress}/${lc(x.chamber)}/${x.jacketNumber}`,
      number: d?.citation || `Jacket ${x.jacketNumber}`,
      title: d?.title ? titleCase(d.title) : undefined,
      meta: join(`${chamberName(x.chamber)} print`, `${ordinal(congress)} Congress`),
    };
  });
}

// ---------- committee meeting & hearing ----------

const videoSite = (url: unknown) => (/youtube/i.test(String(url)) ? 'YouTube' : /senate\.gov/i.test(String(url)) ? 'Senate.gov' : /house\.gov/i.test(String(url)) ? 'House.gov' : 'congress.gov');

/** A witness as a meeting lists them: the name, then position and organization. */
export type Witness = { name: string; role: string };
const witnessRows = (list: { name?: string; position?: string; organization?: string }[] = []): Witness[] =>
  list.map((w) => ({ name: w.name || '', role: join(w.position, w.organization) }));

/** The meeting a hearing links to, read from the link's own url (not from the hearing); null: none. */
export function meetingArg(url?: string): { congress: number; chamber: Chamber; eventId: string } | null {
  const m = /\/committee-meeting\/(\d+)\/(house|senate|joint|nochamber)\/(\d+)\/?(?:[?#]|$)/i.exec(url || '');
  return m ? { congress: Number(m[1]), chamber: m[2]!.toLowerCase() as Chamber, eventId: m[3]! } : null;
}

export function useMeeting({ congress, chamber, id }: { congress: number; chamber: MeetingChamber; id: string }) {
  // The generated type lacks "nochamber", which the API takes.
  const q = G.useGetCommitteeMeetingByCongressChamberAndEventIdQuery({ congress, chamber: chamber as Chamber, eventId: id });
  // congress.gov's pages, and the app's hearing pages, call a meeting of no chamber joint.
  const known: Chamber = chamber === 'nochamber' ? 'joint' : chamber;
  const mt = q.data?.committeeMeeting;
  const now = useNow();
  const committees = useCommitteeNames(mt?.committees);
  const m = useMemo(() => {
    if (!mt) return undefined;
    const loc = mt.location ? join([mt.location.room, mt.location.building].filter(Boolean).join(' '), addressLine(mt.location.address)) : '';
    const related = mt.relatedItems || {};
    const docs = [
      ...(mt.meetingDocuments || []).map((d) => ({ url: d.url, label: d.name || d.documentType, sub: join(d.documentType, d.format, d.description !== d.name && d.description) })),
      ...(mt.witnessDocuments || []).map((d) => ({ url: d.url, label: d.documentType, sub: join('Witness document', d.format, decoded(String(d.url).split('/').pop() || '')) })),
    ].filter((d) => safeUrl(d.url));
    const videos = (mt.videos || []).flatMap((v) => {
      const url = safeUrl(v.url);
      return url ? [{ url, label: videoSite(url) }] : [];
    });
    const witnesses = witnessRows(mt.witnesses);
    const linked: RecordGroup[] = [
      { section: 'Committees', items: committeeItems(committees) },
      { section: 'Related bills', items: legItems(related.bills) },
      {
        section: 'Related nominations',
        items: (related.nominations || []).map((x) => ({
          href: apiHref(x.url),
          label: `PN${x.number}${x.part && Number(x.part) ? '-' + Number(x.part) : ''}`,
          sub: x.congress ? `${ordinal(x.congress)} Congress` : null,
        })),
      },
      { section: 'Related treaties', items: treatyItems(related.treaties as never) },
      {
        section: 'Hearing transcript',
        items: (mt.hearingTranscript || []).map((h) => ({ href: apiHref(h.url) || `/hearing/${congress}/${known}/${h.jacketNumber}`, label: `Jacket ${h.jacketNumber}` })),
      },
    ];
    const bandLabel = `${chamberName(mt.chamber) || chamberName(chamber)} ${lc(mt.type || 'meeting')}`;
    const when = meetingWhen(mt.date);
    const place = meetingPlace(mt.location);
    // congress.gov leaves "Scheduled" on meetings that have happened.
    const stale = /^scheduled$/i.test(mt.meetingStatus || '') && when.at < now;
    const one = chamberName(mt.chamber) || chamberName(chamber);
    const ofChamber = one === 'Joint' ? '' : one;
    return {
      mt,
      bandLabel,
      heading: titleCase(mt.title || `Event ${id}`),
      sentence: meetingSentence({ date: mt.date, status: mt.meetingStatus, location: mt.location }, new Date(now)),
      glance: glanceRows([
        { label: 'Date', value: fullDate(when.day) },
        { label: 'Time', value: when.time && `${when.time} Eastern` },
        { label: place.label, value: place.value },
        { label: 'Type', value: mt.type },
        { label: 'Status', value: !stale && mt.meetingStatus },
        { label: 'Event', value: id },
      ]),
      moreLinks: [
        {
          label: ofChamber ? `${ofChamber} committee meetings, ${ordinal(congress)} Congress` : 'All committee meetings',
          href: collectionHref('meetings', { congress, ...chamberFilter(chamber) }),
        },
      ] as RecordLink[],
      crumbs: sectionCrumbs('meetings', [congressCrumb('meetings', congress), [`Event ${id}`, null]]),
      eyebrow: join(bandLabel, `${ordinal(congress)} Congress`),
      status: mt.meetingStatus ? (meetingStatusTag(mt.meetingStatus) as Tag) : null,
      title: mt.title || `Event ${id}`,
      site: `https://www.congress.gov/event/${ordinal(congress)}-congress/${known}-event/${id}`,
      facts: [
        { k: 'When', v: dateTime(mt.date) },
        { k: 'Where', v: loc },
        { k: 'Type', v: mt.type },
        { k: 'Status', v: mt.meetingStatus },
      ] as Fact[],
      linked,
      videos,
      witnesses,
      docs,
      hasMain: videos.length > 0 || witnesses.length > 0 || docs.length > 0,
      apiPath: `committee-meeting/${congress}/${chamber}/${id}`,
    };
  }, [mt, committees, congress, chamber, known, id, now]);
  return { q, m, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}

export function useHearing({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const q = G.useGetHearingByCongressChamberAndJacketNumberQuery({ congress, chamber, jacketNumber: jacket });
  const h = q.data?.hearing;
  const now = useNow();
  // A hearing has no witnesses of its own; its linked meeting may. The page never waits for it.
  const meeting = G.useGetCommitteeMeetingByCongressChamberAndEventIdQuery(meetingArg(h?.associatedMeeting?.url) ?? skipToken);
  const witnessList = meeting.currentData?.committeeMeeting?.witnesses;
  const m = useMemo(() => {
    if (!h) return undefined;
    const part = (h as { part?: string }).part;
    const dates = (h.dates || []).map((d) => d.date);
    const names = (h.committees || []).flatMap((c) => (c.name ? [c.name] : []));
    return {
      h,
      bandLabel: h.citation || `${chamberName(h.chamber) || chamberName(chamber)} hearing`,
      heading: titleCase(h.title || `Hearing ${jacket}`),
      sentence: hearingSentence({ committees: names, dates }, new Date(now)),
      glance: glanceRows([
        { label: 'Held', value: hearingDates(dates).text },
        { label: 'Chamber', value: chamberName(h.chamber) },
        committeeFact(h.committees || []),
        { label: 'Citation', value: h.citation },
        { label: 'Jacket', value: jacket },
        { label: 'Part', value: part },
      ]),
      readLinks: readLinks(h.formats || []),
      moreLinks: [
        { label: 'More published hearings', href: collectionHref('hearings', { congress, ...chamberFilter(chamber) }) },
        { label: 'Committee meetings', href: collectionHref('meetings', { congress, ...chamberFilter(chamber) }) },
      ] as RecordLink[],
      crumbs: sectionCrumbs('hearings', [congressCrumb('hearings', congress), [h.citation || `Jacket ${jacket}`, null]]),
      eyebrow: join(h.citation || 'Hearing', chamberName(h.chamber), `${ordinal(congress)} Congress`),
      title: h.title || `Hearing ${jacket}`,
      facts: [
        { k: 'Held', v: (h.dates || []).map((d) => day(d.date)).join(', ') },
        { k: 'Chamber', v: chamberName(h.chamber) },
        { k: 'Part', v: part },
        { k: 'Jacket', v: jacket },
      ] as Fact[],
      linked: [
        { section: 'Committees', items: committeeItems(h.committees) },
        {
          section: 'Meeting',
          items: h.associatedMeeting ? [{ href: apiHref(h.associatedMeeting.url), label: `Event ${h.associatedMeeting.eventId}`, sub: 'Committee meeting page' }] : [],
        },
      ] as RecordGroup[],
      transcript: (h.formats || []) as TextLink[],
      witnesses: witnessRows(witnessList),
      apiPath: `hearing/${congress}/${chamber}/${jacket}`,
    };
  }, [h, witnessList, congress, chamber, jacket, now]);
  // A linked meeting that failed to load is not one with no witnesses.
  const witnessesFailed = meeting.isError ? { error: meeting.error, retry: () => void meeting.refetch(), kept: !!meeting.currentData } : undefined;
  return { q, m, witnessesFailed, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, meeting) };
}
