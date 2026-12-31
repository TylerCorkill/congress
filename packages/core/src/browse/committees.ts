'use client';

import { useMemo } from 'react';
import { skipToken } from '@reduxjs/toolkit/query';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useRefresh } from '../fetching';
import { currentCongress, dateTime, day, join, lc, legLabel, ordinal, safeUrl } from '../format';
import { apiHref, collectionHref, legHref, withParams } from '../routes';
import type { AppDispatch } from '../store';
import type { Tag } from '../ui';
import { houseCommRows, nominationRows, reportRows, senateCommRows } from './collections';
import {
  committeeItems,
  congressCrumb,
  legItems,
  opts,
  refetchAll,
  run,
  sectionCrumbs,
  textFormats,
  treatyItems,
  type Chamber,
  type Fact,
  type RecordGroup,
} from './details';
import { meetingStatusTag, type RowConfig } from './rows';

// The Committees section's detail pages: /committee/{chamber}/{code},
// /committee-report/{c}/{type}/{n}, /committee-print/{c}/{chamber}/{jacket},
// /committee-meeting/{c}/{chamber}/{id} and /hearing/{c}/{chamber}/{jacket}. Web views:
// apps/web/components/browse/details/committees.tsx.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type CommitteeBillItem = NonNullable<NonNullable<G.GetCommitteeBillsApiResponse['committee-bills']>['bills']>[number];
export const committeeBillRows: RowConfig<CommitteeBillItem, G.GetBillApiResponse> = {
  keyOf: (b) => `${b.congress}-${lc(b.type)}-${b.number}`,
  enrich: (b) => (d) => run(d, api.endpoints.getBill.initiate({ congress: Number(b.congress), billType: lc(b.type) as 'hr', billNumber: Number(b.number) }, opts())),
  row: (b, d) => ({
    href: legHref(b.congress, b.type, b.number),
    num: legLabel(b.type, b.number),
    title: d?.bill?.title,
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
  const q = G.useGetCommitteeByChamberAndCodeQuery({ chamber, committeeCode: code });
  const c = q.data?.committee;
  const m = useMemo(() => {
    if (!c) return undefined;
    const hist = [...(c.history || [])].sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
    const name = hist[0]?.officialName || hist[0]?.libraryOfCongressName || (c as { name?: string }).name || code.toUpperCase();
    const established = hist[hist.length - 1]?.startDate;
    const former = hist.slice(1).filter((h) => (h.officialName || h.libraryOfCongressName) !== name);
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
    const chamberFilter = chamber === 'joint' ? {} : { chamber };
    const who = chamber === 'joint' ? 'All' : Chamber;
    const linked: RecordGroup[] = [
      ...(c.parent ? [{ section: 'Parent committee', items: [{ label: c.parent.name || '', href: apiHref(c.parent.url) }] }] : []),
      {
        section: 'Meetings and hearings',
        items: [
          { label: `${who} committee meetings, ${ordinal(currentCongress())} Congress`, href: collectionHref('meetings', chamberFilter) },
          { label: `${who} published hearings`, href: collectionHref('hearings', chamberFilter) },
        ],
      },
      { section: 'Prints', items: [{ label: `${who} committee prints`, href: collectionHref('prints', chamberFilter) }] },
    ];
    return {
      c,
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
  }, [c, chamber, code, tabParam]);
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

// ---------- committee report & print ----------

const REPORT_PATH: Record<string, string> = { hrpt: 'house-report', srpt: 'senate-report', erpt: 'executive-report' };

/** A record's text links (only the http(s) ones); none: "No text has been published". */
export type TextLink = { url?: string; type?: string; label?: string };
export const shownText = (list: TextLink[]) => list.filter((f) => safeUrl(f.url));

export function useReport({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const arg = { congress, reportType: type, reportNumber: number };
  const q = G.useGetCommitteeReportByCongressTypeAndNumberQuery(arg);
  const text = G.useGetCommitteeReportTextQuery(arg);
  const parts = q.data?.committeeReports || [];
  const r = parts[0];
  const m = useMemo(() => {
    if (!r) return undefined;
    const facts: Fact[] = [
      { k: 'Chamber', v: r.chamber },
      { k: 'Issued', v: day(r.issueDate) },
      { k: 'Session', v: r.sessionNumber },
      { k: 'Parts', v: parts.length > 1 ? parts.length : null },
    ];
    const linked: RecordGroup[] = [
      { section: 'Associated legislation', items: legItems(r.associatedBill) },
      { section: 'Associated treaties', items: treatyItems(r.associatedTreaties as never) },
      { section: 'Committees', items: committeeItems(r.committees) },
    ];
    return {
      r,
      crumbs: sectionCrumbs('reports', [congressCrumb('reports', congress), [r.citation || `Report ${number}`, null]]),
      eyebrow: `${r.citation} · ${ordinal(congress)} Congress`,
      conference: !!r.isConferenceReport,
      title: r.title || r.citation || '',
      site: `https://www.congress.gov/congressional-report/${ordinal(congress)}-congress/${REPORT_PATH[type] || 'house-report'}/${number}`,
      facts,
      linked,
      apiPath: `committee-report/${congress}/${type}/${number}`,
    };
  }, [r, parts.length, congress, type, number]);
  const textList: TextLink[] = textFormats(text.data?.text).map((f) => ({ ...f, label: f.isErrata === 'Y' ? `${f.type} (errata)` : f.type }));
  return { q, m, text, textList, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, text) };
}

export function usePrint({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const arg = { congress, chamber, jacketNumber: jacket };
  const q = G.useGetCommitteePrintByCongressChamberAndJacketNumberQuery(arg);
  const text = G.useGetCommitteePrintTextQuery(arg);
  const p = q.data?.committeePrint?.[0];
  const m = useMemo(() => {
    if (!p) return undefined;
    return {
      p,
      crumbs: sectionCrumbs('prints', [congressCrumb('prints', congress), [p.citation ? `CP ${p.citation}` : `Jacket ${jacket}`, null]]),
      eyebrow: join(p.citation ? `Committee print ${p.citation}` : 'Committee print', p.chamber, `${ordinal(congress)} Congress`),
      title: p.title || `Jacket ${jacket}`,
      facts: [
        { k: 'Chamber', v: p.chamber },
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
  return { q, m, text, textList, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, text) };
}

// ---------- committee meeting & hearing ----------

const videoSite = (url: unknown) => (/youtube/i.test(String(url)) ? 'YouTube' : /senate\.gov/i.test(String(url)) ? 'Senate.gov' : /house\.gov/i.test(String(url)) ? 'House.gov' : 'congress.gov');

/** A witness as a meeting lists them: the name, then position and organization. */
export type Witness = { name: string; role: string };
const witnessRows = (list: { name?: string; position?: string; organization?: string }[] = []): Witness[] =>
  list.map((w) => ({ name: w.name || '', role: join(w.position, w.organization) }));

/** The meeting a hearing links to, read from the link's own url (not from the hearing); null: none. */
export function meetingArg(url?: string): { congress: number; chamber: Chamber; eventId: string } | null {
  const m = /\/committee-meeting\/(\d+)\/(house|senate|joint)\/(\d+)\/?(?:[?#]|$)/i.exec(url || '');
  return m ? { congress: Number(m[1]), chamber: m[2]!.toLowerCase() as Chamber, eventId: m[3]! } : null;
}

export function useMeeting({ congress, chamber, id }: { congress: number; chamber: Chamber; id: string }) {
  const q = G.useGetCommitteeMeetingByCongressChamberAndEventIdQuery({ congress, chamber, eventId: id });
  const mt = q.data?.committeeMeeting;
  const m = useMemo(() => {
    if (!mt) return undefined;
    const loc = mt.location ? join([mt.location.room, mt.location.building].filter(Boolean).join(' '), mt.location.address) : '';
    const related = mt.relatedItems || {};
    const docs = [
      ...(mt.meetingDocuments || []).map((d) => ({ url: d.url, label: d.name || d.documentType, sub: join(d.documentType, d.format, d.description !== d.name && d.description) })),
      ...(mt.witnessDocuments || []).map((d) => ({ url: d.url, label: d.documentType, sub: join('Witness document', d.format, decodeURIComponent(String(d.url).split('/').pop() || '')) })),
    ].filter((d) => safeUrl(d.url));
    const videos = (mt.videos || []).map((v) => ({ url: v.url, label: videoSite(v.url) }));
    const witnesses = witnessRows(mt.witnesses);
    const linked: RecordGroup[] = [
      { section: 'Committees', items: committeeItems(mt.committees) },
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
        items: (mt.hearingTranscript || []).map((h) => ({ href: apiHref(h.url) || `/hearing/${congress}/${chamber}/${h.jacketNumber}`, label: `Jacket ${h.jacketNumber}` })),
      },
    ];
    return {
      mt,
      crumbs: sectionCrumbs('meetings', [congressCrumb('meetings', congress), [`Event ${id}`, null]]),
      eyebrow: join(`${mt.chamber} ${lc(mt.type || 'meeting')}`, `${ordinal(congress)} Congress`),
      status: mt.meetingStatus ? (meetingStatusTag(mt.meetingStatus) as Tag) : null,
      title: mt.title || `Event ${id}`,
      site: `https://www.congress.gov/event/${ordinal(congress)}-congress/${chamber}-event/${id}`,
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
  }, [mt, congress, chamber, id]);
  return { q, m, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}

export function useHearing({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const q = G.useGetHearingByCongressChamberAndJacketNumberQuery({ congress, chamber, jacketNumber: jacket });
  const h = q.data?.hearing;
  // A hearing has no witnesses of its own; its linked meeting may. The page never waits for it.
  const meeting = G.useGetCommitteeMeetingByCongressChamberAndEventIdQuery(meetingArg(h?.associatedMeeting?.url) ?? skipToken);
  const witnessList = meeting.currentData?.committeeMeeting?.witnesses;
  const m = useMemo(() => {
    if (!h) return undefined;
    return {
      h,
      crumbs: sectionCrumbs('hearings', [congressCrumb('hearings', congress), [h.citation || `Jacket ${jacket}`, null]]),
      eyebrow: join(h.citation || 'Hearing', h.chamber, `${ordinal(congress)} Congress`),
      title: h.title || `Hearing ${jacket}`,
      facts: [
        { k: 'Held', v: (h.dates || []).map((d) => day(d.date)).join(', ') },
        { k: 'Chamber', v: h.chamber },
        { k: 'Part', v: (h as { part?: string }).part },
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
  }, [h, witnessList, congress, chamber, jacket]);
  return { q, m, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q, meeting) };
}
