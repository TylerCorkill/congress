'use client';

import Link from 'next/link';
import type { ComponentType } from 'react';
import { congressApi as api } from '@/store/congressApi.generated';
import type * as G from '@/store/congressApi.generated';
import type { AppDispatch } from '@/store/store';
import { amdtLabel, clip, congressFirstYear, dateTime, day, join, label, lc, legLabel, longDay, ordinal, stripTags, TYPE_LABEL, uniqBy } from '@/lib/format';
import { billHref, houseVoteHref, legHref, withParams } from '@/lib/routes';
import { Pill } from '../ui';
import { amendmentOutcome, cmteNames, LatestLine, Lines, MeetingStatusPill, nominationId, nominationStatus, voteResultCls, type RowConfig } from './common';
import type { VizProps } from './viz';
import { HouseVotesViz, MeetingsViz, NominationsViz, RecordViz, recordPages } from './viz';

// Every congress.gov collection outside bills and members. One generic list page
// per entry (app/browse/[key]), all calls through the generated endpoints.

type Item<R, K extends keyof NonNullable<R>> = NonNullable<NonNullable<R>[K]> extends readonly (infer U)[] ? U : never;
type Chamber = 'house' | 'senate' | 'joint';
const chamberOf = (s: unknown) => lc(s) as Chamber;

export type ListArgs = { congress: number; sub: string; offset: number; limit: number };
export type ListResult<T> = { items: T[]; total: number };

export type Collection<T = unknown, D = unknown> = RowConfig<T, D> & {
  title: string;
  group: string;
  blurb: string;
  minCongress?: number; // has a Congress filter, from this Congress on
  sub?: { param: string; name: string; options: [string, string][] };
  pageSize?: number;
  note?: string;
  sortPage?: (a: T, b: T) => number;
  list: (dispatch: AppDispatch, a: ListArgs) => Promise<ListResult<T>>;
  Viz?: ComponentType<VizProps<T, D>>;
};

// Build a typed collection (keeps T/D inferred inside each entry).
const collection = <T, D = never>(c: Collection<T, D>) => c as unknown as Collection;
const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as { unwrap: () => Promise<R> }).unwrap();
const page = <R extends { pagination?: { count?: number } }, T>(r: R, items: T[] | undefined): ListResult<T> => ({ items: items || [], total: r.pagination?.count ?? items?.length ?? 0 });
const chamberSub = (extra: [string, string][] = []) => ({ param: 'chamber', name: 'Chamber', options: [['', 'Both chambers'], ['house', 'House'], ['senate', 'Senate'], ...extra] as [string, string][] });
const sub0 = { subscribe: false } as const;

// ---------- row configs reused by detail pages ----------

type NominationItem = Item<G.GetNominationsByCongressApiResponse, 'nominations'>;
export const nominationRows: RowConfig<NominationItem> = {
  keyOf: (n) => `${n.congress}-${nominationId(n)}`,
  row: (n) => {
    const [status, cls] = nominationStatus(n);
    return {
      href: `/nomination/${n.congress}/${nominationId(n)}`,
      num: n.citation || `PN${n.number}`,
      title: n.description,
      // Military and Coast Guard lists have no description.
      fallback: `${n.organization || 'Nomination'}${n.nominationType?.isMilitary ? ' promotions' : ''}`,
      meta: <Lines>{[join(n.organization, n.receivedDate && `received ${day(n.receivedDate)}`), <LatestLine key="l" a={n.latestAction} />]}</Lines>,
      search: [n.organization, n.latestAction?.text],
      side: (
        <>
          {n.nominationType?.isMilitary && <Pill>Military</Pill>}
          <Pill cls={cls}>{status}</Pill>
        </>
      ),
    };
  },
};

type ReportItem = Item<G.GetCommitteeReportByCongressApiResponse, 'reports'>;
type ReportDetail = G.GetCommitteeReportByCongressTypeAndNumberApiResponse;
const reportType = (t: unknown) => lc(t) as 'hrpt' | 'srpt' | 'erpt';
export const reportRows: RowConfig<ReportItem, ReportDetail> = {
  keyOf: (r) => `${r.congress}-${lc(r.type)}-${r.number}-${r.part}`,
  enrich: (r) => (d) =>
    run(d, api.endpoints.getCommitteeReportByCongressTypeAndNumber.initiate({ congress: Number(r.congress), reportType: reportType(r.type), reportNumber: Number(r.number) }, sub0)),
  row: (r, d) => {
    const rd = d?.committeeReports?.[0];
    return {
      href: `/committee-report/${r.congress}/${lc(r.type)}/${r.number}`,
      num: r.citation,
      title: rd?.title,
      meta: join(rd && day(rd.issueDate), cmteNames(rd?.committees), Number(r.part) > 1 && `part ${r.part}`),
      side: rd?.isConferenceReport ? <Pill>Conference</Pill> : null,
    };
  },
};

type CommItem = { congress?: number; number?: number | string; communicationType?: { code?: string; name?: string }; referralDate?: string; url?: string };
type CommDetail = {
  reportNature?: string; abstract?: string; submittingAgency?: string; congressionalRecordDate?: string; isRulemaking?: string | boolean; committees?: { name?: string }[];
};
function communicationRows(prefix: 'house-communication' | 'senate-communication'): RowConfig<CommItem, CommDetail> {
  return {
    keyOf: (c) => `${c.congress}-${c.communicationType?.code}-${c.number}`,
    enrich: (c) => async (d) => {
      const code = lc(c.communicationType?.code);
      if (prefix === 'house-communication') {
        const r = await run<G.GetHouseCommunicationsByCongressTypeAndNumberApiResponse>(
          d,
          api.endpoints.getHouseCommunicationsByCongressTypeAndNumber.initiate({ congress: Number(c.congress), communicationType: code as 'ec', communicationNumber: Number(c.number) }, sub0),
        );
        return (r.houseCommunication || {}) as CommDetail;
      }
      const r = await run<G.GetSenateCommunicationByCongressTypeAndNumberApiResponse>(
        d,
        api.endpoints.getSenateCommunicationByCongressTypeAndNumber.initiate({ congress: Number(c.congress), communicationType: code as 'ec', communicationNumber: Number(c.number) }, sub0),
      );
      return (r.senateCommunication || {}) as CommDetail;
    },
    row: (c, cd) => ({
      href: `/${prefix}/${c.congress}/${lc(c.communicationType?.code)}/${c.number}`,
      num: `${c.communicationType?.code || ''} ${c.number}`,
      title: cd && clip(cd.reportNature || cd.abstract),
      fallback: c.communicationType?.name,
      meta: join(cd?.submittingAgency, cd?.congressionalRecordDate && `received ${day(cd.congressionalRecordDate)}`, c.referralDate && `referred ${day(c.referralDate)}`, cmteNames(cd?.committees)),
      side: String(cd?.isRulemaking) === 'True' || cd?.isRulemaking === true ? <Pill>Rulemaking</Pill> : null,
    }),
  };
}
export const houseCommRows = communicationRows('house-communication');
export const senateCommRows = communicationRows('senate-communication');

// ---------- the collections ----------

type AmendmentItem = Item<G.GetAmendmentsByCongressApiResponse, 'amendments'>;
type HouseVoteItem = Item<G.GetHouseVotesByCongressApiResponse, 'houseRollCallVotes'>;
type TreatyItem = Item<G.GetTreatiesByCongressApiResponse, 'treaties'>;
type CommitteeItem = Item<G.GetCommitteesByCongressApiResponse, 'committees'>;
type PrintItem = Item<G.GetCommitteePrintsByCongressApiResponse, 'committeePrints'>;
type MeetingItem = Item<G.GetCommitteeMeetingsByCongressApiResponse, 'committeeMeetings'>;
type HearingItem = Item<G.GetHearingsByCongressApiResponse, 'hearings'>;
type RequirementItem = Item<G.GetHouseRequirementsApiResponse, 'houseRequirements'>;
type DailyItem = Item<G.GetDailyCongressionalRecordsApiResponse, 'dailyCongressionalRecord'>;
type BoundItem = Item<G.GetBoundCongressionalRecordsApiResponse, 'boundCongressionalRecord'>;
type CrsItem = Item<G.GetCrsReportsApiResponse, 'CRSReports'>;
type CongressItem = Item<G.GetCongressesApiResponse, 'congresses'>;
type SummaryItem = Item<G.GetSummariesByCongressApiResponse, 'summaries'>;

export const treatyHref = (c: unknown, n: unknown, suffix?: string | null) => `/treaty/${c}/${n}${suffix ? '/' + suffix : ''}`;

export const COLLECTIONS: Record<string, Collection> = {
  amendments: collection<AmendmentItem, G.GetAmendmentApiResponse>({
    title: 'Amendments',
    group: 'Legislation',
    blurb: 'House and Senate amendments to bills, resolutions, treaties and other amendments.',
    minCongress: 97,
    sub: { param: 'type', name: 'Type', options: [['', 'All amendments'], ['hamdt', 'House amendments'], ['samdt', 'Senate amendments'], ['suamdt', 'Senate unprinted']] },
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetAmendmentsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getAmendmentsByCongressAndType.initiate({ congress, amendmentType: sub, offset, limit }, sub0)
          : api.endpoints.getAmendmentsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.amendments);
    },
    keyOf: (a) => `${a.congress}-${lc(a.type)}-${a.number}`,
    // The list includes a description for most House amendments; others need the detail.
    enrich: (a) =>
      a.description || a.purpose
        ? null
        : (d) => run(d, api.endpoints.getAmendment.initiate({ congress: Number(a.congress), amendmentType: lc(a.type), amendmentNumber: String(a.number) }, sub0)),
    row: (a, d) => {
      const ad = d?.amendment;
      // A treaty target has no type/title; it's labelled as an amendment target either way.
      const target = (ad?.amendedBill || ad?.amendedAmendment || ad?.amendedTreaty) as { type?: string; number?: unknown; title?: string } | undefined;
      const outcome = amendmentOutcome(a.latestAction?.text);
      return {
        href: `/amendment/${a.congress}/${lc(a.type)}/${a.number}`,
        num: amdtLabel(a.type, a.number),
        title:
          a.description ||
          a.purpose ||
          ad?.purpose ||
          ad?.description ||
          (target ? `Amendment to ${legLabel(target.type, target.number)}${target.title ? ': ' + target.title : ''}` : null),
        fallback: `Amendment ${a.number}`,
        meta: <Lines>{[ad?.sponsors?.[0]?.fullName, <LatestLine key="l" a={a.latestAction} />]}</Lines>,
        search: [ad?.sponsors?.[0]?.fullName, a.latestAction?.text],
        side: outcome ? <Pill cls={outcome[1]}>{outcome[0]}</Pill> : null,
      };
    },
  }),

  summaries: collection<SummaryItem>({
    title: 'Bill summaries',
    group: 'Legislation',
    blurb: 'Congressional Research Service summaries of bills, most recently published or revised first.',
    minCongress: 93,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ...Object.entries(TYPE_LABEL)] },
    list: async (d, { congress, sub, offset, limit }) => {
      // Without fromDateTime this endpoint only returns the last day's updates.
      const extra = { sort: 'updateDate desc', fromDateTime: `${congressFirstYear(congress)}-01-01T00:00:00Z`, offset, limit };
      const r = await run<G.GetSummariesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getSummariesByCongressAndBillType.initiate({ congress, billType: sub as never, ...extra }, sub0)
          : api.endpoints.getSummariesByCongress.initiate({ congress, ...extra }, sub0),
      );
      return page(r, r.summaries);
    },
    keyOf: (s, i) => `${s.bill?.congress}-${s.bill?.type}-${s.bill?.number}-${s.versionCode}-${i}`,
    row: (s) => ({
      href: billHref(s.bill?.congress, s.bill?.type, s.bill?.number),
      num: label(s.bill?.type, s.bill?.number),
      title: s.bill?.title,
      meta: (
        <>
          <b>{s.actionDesc}</b> · {day(s.actionDate)}
          <br />
          {clip(stripTags(s.text), 300)}
        </>
      ),
      search: [s.actionDesc, stripTags(s.text)],
    }),
  }),

  'house-votes': collection<HouseVoteItem, G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse>({
    title: 'House roll-call votes',
    group: 'Legislation',
    Viz: HouseVotesViz,
    blurb: 'Every recorded vote in the House, with how each member voted. Available from the 115th Congress (2017).',
    minCongress: 115,
    sub: { param: 'session', name: 'Session', options: [['', 'Both sessions'], ['1', '1st session'], ['2', '2nd session']] },
    note: 'Sorted by date within each page.',
    sortPage: (a, b) => String(b.startDate).localeCompare(String(a.startDate)),
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetHouseVotesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: Number(sub) as 1 | 2, offset, limit }, sub0)
          : api.endpoints.getHouseVotesByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.houseRollCallVotes);
    },
    keyOf: (v) => `${v.congress}-${v.sessionNumber}-${v.rollCallNumber}`,
    enrich: (v) => (d) =>
      run(d, api.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress: Number(v.congress), session: Number(v.sessionNumber) as 1 | 2, voteNumber: Number(v.rollCallNumber) }, sub0)),
    row: (v, d) => {
      const q = d?.houseRollCallVote?.voteQuestion;
      const leg = v.legislationType && legHref(v.congress, v.legislationType, v.legislationNumber);
      return {
        href: houseVoteHref(v.congress, v.sessionNumber, v.rollCallNumber),
        num: `Roll ${v.rollCallNumber}`,
        title: q,
        fallback: v.voteType,
        meta: (
          <>
            {leg && (
              <>
                <Link href={leg}>{legLabel(v.legislationType, v.legislationNumber)}</Link> ·{' '}
              </>
            )}
            {join(dateTime(v.startDate), v.voteType)}
          </>
        ),
        search: [v.legislationType && legLabel(v.legislationType, v.legislationNumber), v.voteType],
        side: <Pill cls={voteResultCls(v.result)}>{v.result}</Pill>,
      };
    },
  }),

  nominations: collection<NominationItem, unknown>({
    title: 'Nominations',
    group: 'Senate business',
    Viz: NominationsViz,
    blurb: 'Presidential nominations sent to the Senate: judges, ambassadors, officials and military promotions.',
    minCongress: 100,
    list: async (d, { congress, offset, limit }) => {
      const r = await run<G.GetNominationsByCongressApiResponse>(d, api.endpoints.getNominationsByCongress.initiate({ congress, offset, limit }, sub0));
      return page(r, r.nominations);
    },
    ...nominationRows,
  }),

  treaties: collection<TreatyItem, G.GetTreatyByCongressAndNumberApiResponse>({
    title: 'Treaties',
    group: 'Senate business',
    blurb: 'Treaty documents transmitted to the Senate for advice and consent to ratification.',
    minCongress: 90,
    list: async (d, { congress, offset, limit }) => {
      const r = await run<G.GetTreatiesByCongressApiResponse>(d, api.endpoints.getTreatiesByCongress.initiate({ congress, offset, limit }, sub0));
      return page(r, r.treaties);
    },
    keyOf: (t) => `${t.congressReceived}-${t.number}-${t.suffix || ''}`,
    enrich: (t) => (d) =>
      t.suffix
        ? run(d, api.endpoints.getTreatyPartition.initiate({ congress: Number(t.congressReceived), treatyNumber: Number(t.number), treatySuffix: String(t.suffix) }, sub0))
        : run(d, api.endpoints.getTreatyByCongressAndNumber.initiate({ congress: Number(t.congressReceived), treatyNumber: Number(t.number) }, sub0)),
    row: (t, d) => {
      const td = d?.treaty?.[0];
      const short = td?.titles?.find((x) => /short/i.test(String(x.titleType)))?.title || td?.titles?.[0]?.title;
      return {
        href: treatyHref(t.congressReceived, t.number, t.suffix),
        num: `T.Doc. ${t.congressReceived}-${t.number}${t.suffix || ''}`,
        title: short,
        fallback: t.topic,
        meta: join(t.topic, t.transmittedDate && `transmitted ${day(t.transmittedDate)}`, (td?.countriesParties || []).map((c) => c.name).join(', ')),
        side: td?.inForceDate ? <Pill cls="law">In force</Pill> : null,
      };
    },
  }),

  committees: collection<CommitteeItem>({
    title: 'Committees',
    group: 'Committees',
    blurb: 'House, Senate and joint committees and subcommittees, with their bills, reports and nominations.',
    minCongress: 113,
    pageSize: 250,
    sub: chamberSub([['joint', 'Joint']]),
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetCommitteesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteesByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, sub0)
          : api.endpoints.getCommitteesByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.committees);
    },
    sortPage: (a, b) =>
      String(a.chamber).localeCompare(String(b.chamber)) || (a.parent ? 1 : 0) - (b.parent ? 1 : 0) || String(a.name).localeCompare(String(b.name)),
    keyOf: (c) => String(c.systemCode),
    row: (c) => ({
      href: `/committee/${lc(c.chamber)}/${c.systemCode}`,
      num: c.chamber,
      title: c.name,
      meta: join(c.committeeTypeCode, c.parent && `Subcommittee of ${c.parent.name}`),
    }),
  }),

  reports: collection<ReportItem, ReportDetail>({
    title: 'Committee reports',
    group: 'Committees',
    blurb: 'Reports that accompany legislation out of committee, plus Senate executive reports.',
    minCongress: 104,
    sub: { param: 'type', name: 'Type', options: [['', 'All reports'], ['hrpt', 'House reports'], ['srpt', 'Senate reports'], ['erpt', 'Executive reports']] },
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetCommitteeReportByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteeReportsByCongressAndType.initiate({ congress, reportType: reportType(sub), offset, limit }, sub0)
          : api.endpoints.getCommitteeReportByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.reports);
    },
    ...reportRows,
  }),

  prints: collection<PrintItem, G.GetCommitteePrintByCongressChamberAndJacketNumberApiResponse>({
    title: 'Committee prints',
    group: 'Committees',
    blurb: 'Committee prints: draft text, staff studies and other committee publications.',
    minCongress: 97,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetCommitteePrintsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteePrintsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, sub0)
          : api.endpoints.getCommitteePrintsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.committeePrints);
    },
    keyOf: (p) => `${p.congress}-${lc(p.chamber)}-${p.jacketNumber}`,
    enrich: (p) => (d) =>
      run(d, api.endpoints.getCommitteePrintByCongressChamberAndJacketNumber.initiate({ congress: Number(p.congress), chamber: chamberOf(p.chamber), jacketNumber: Number(p.jacketNumber) }, sub0)),
    row: (p, d) => {
      const pd = d?.committeePrint?.[0];
      return {
        href: `/committee-print/${p.congress}/${lc(p.chamber)}/${p.jacketNumber}`,
        num: pd?.citation ? `CP ${pd.citation}` : `${p.chamber} print`,
        title: pd?.title,
        fallback: `Jacket ${p.jacketNumber}`,
        meta: join(cmteNames(pd?.committees), (pd?.associatedBills || []).map((b) => label(b.type, b.number)).join(', ')),
      };
    },
  }),

  meetings: collection<MeetingItem, G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse>({
    title: 'Committee meetings',
    group: 'Committees',
    Viz: MeetingsViz,
    blurb: 'Scheduled and past hearings, markups and business meetings, with witnesses and documents.',
    minCongress: 113,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetCommitteeMeetingsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteeMeetingsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, sub0)
          : api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.committeeMeetings);
    },
    keyOf: (m) => String(m.eventId),
    enrich: (m) => (d) =>
      run(d, api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: chamberOf(m.chamber), eventId: String(m.eventId) }, sub0)),
    row: (m, d) => {
      const md = d?.committeeMeeting;
      return {
        href: `/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`,
        num: m.chamber,
        title: md?.title,
        fallback: `Event ${m.eventId}`,
        meta: join(dateTime(md?.date), md?.type, cmteNames(md?.committees)),
        side: <MeetingStatusPill s={md?.meetingStatus} />,
      };
    },
  }),

  hearings: collection<HearingItem, G.GetHearingByCongressChamberAndJacketNumberApiResponse>({
    title: 'Hearings',
    group: 'Committees',
    blurb: 'Published hearing transcripts, with dates, committees and full text.',
    minCongress: 99,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetHearingsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHearingsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, sub0)
          : api.endpoints.getHearingsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.hearings);
    },
    keyOf: (h) => `${h.congress}-${lc(h.chamber)}-${h.jacketNumber}`,
    enrich: (h) => (d) =>
      run(d, api.endpoints.getHearingByCongressChamberAndJacketNumber.initiate({ congress: Number(h.congress), chamber: chamberOf(h.chamber), jacketNumber: Number(h.jacketNumber) }, sub0)),
    row: (h, d) => {
      const hd = d?.hearing;
      return {
        href: `/hearing/${h.congress}/${lc(h.chamber)}/${h.jacketNumber}`,
        num: hd?.citation || `${h.chamber}${h.number ? ' #' + h.number : ''}`,
        title: hd?.title,
        fallback: `Jacket ${h.jacketNumber}`,
        meta: join((hd?.dates || []).map((x) => day(x.date)).join(', '), cmteNames(hd?.committees)),
      };
    },
  }),

  'house-communications': collection<CommItem, CommDetail>({
    title: 'House communications',
    group: 'Communications',
    blurb: 'Executive communications, presidential messages, memorials and petitions received by the House.',
    minCongress: 112,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ['ec', 'Executive communications'], ['pm', 'Presidential messages'], ['ml', 'Memorials'], ['pt', 'Petitions']] },
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetHouseCommunicationsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHouseCommunicationsByCongressAndType.initiate({ congress, communicationType: sub as 'ec', offset, limit }, sub0)
          : api.endpoints.getHouseCommunicationsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.houseCommunications);
    },
    ...houseCommRows,
  }),

  'senate-communications': collection<CommItem, CommDetail>({
    title: 'Senate communications',
    group: 'Communications',
    blurb: 'Executive communications, presidential messages and petitions or memorials received by the Senate.',
    minCongress: 114,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ['ec', 'Executive communications'], ['pm', 'Presidential messages'], ['pom', 'Petitions & memorials']] },
    list: async (d, { congress, sub, offset, limit }) => {
      const r = await run<G.GetSenateCommunicationsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getSenateCommunicationsByCongressAndType.initiate({ congress, communicationType: sub as 'ec', offset, limit }, sub0)
          : api.endpoints.getSenateCommunicationsByCongress.initiate({ congress, offset, limit }, sub0),
      );
      return page(r, r.senateCommunications);
    },
    ...senateCommRows,
  }),

  requirements: collection<RequirementItem, G.GetHouseRequirementByNumberApiResponse>({
    title: 'House requirements',
    group: 'Communications',
    blurb: 'Reports that agencies are required by law to send the House, and how often.',
    list: async (d, { offset, limit }) => {
      const r = await run<G.GetHouseRequirementsApiResponse>(d, api.endpoints.getHouseRequirements.initiate({ offset, limit }, sub0));
      return page(r, r.houseRequirements);
    },
    keyOf: (r) => String(r.number),
    enrich: (r) => (d) => run(d, api.endpoints.getHouseRequirementByNumber.initiate({ requirementNumber: Number(r.number) }, sub0)),
    row: (r, d) => {
      const rd = d?.houseRequirement;
      return {
        href: `/house-requirement/${r.number}`,
        num: `Req. ${r.number}`,
        title: rd?.nature && clip(rd.nature),
        meta: join(rd?.submittingAgency, rd?.frequency),
        side: rd && !rd.activeRecord ? <Pill>Inactive</Pill> : null,
      };
    },
  }),

  'daily-record': collection<DailyItem, G.GetDailyCongressionalRecordIssueApiResponse>({
    title: 'Congressional Record',
    group: 'Records & research',
    blurb: 'Daily issues of the Congressional Record: floor proceedings, remarks and the Daily Digest.',
    Viz: RecordViz,
    list: async (d, { offset, limit }) => {
      const r = await run<G.GetDailyCongressionalRecordsApiResponse>(d, api.endpoints.getDailyCongressionalRecords.initiate({ offset, limit }, sub0));
      return page(r, r.dailyCongressionalRecord);
    },
    keyOf: (r) => `${r.volumeNumber}-${r.issueNumber}`,
    enrich: (r) => (d) => run(d, api.endpoints.getDailyCongressionalRecordIssue.initiate({ volumeNumber: Number(r.volumeNumber), issueNumber: Number(r.issueNumber) }, sub0)),
    row: (r, d) => {
      const pages = d?.issue && Object.values(recordPages(d.issue)).reduce((a, b) => a + b, 0);
      return {
        href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
        num: `Vol. ${r.volumeNumber}, No. ${r.issueNumber}`,
        title: longDay(r.issueDate),
        meta: join(`${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`, pages && `${pages} pages`),
      };
    },
  }),

  'bound-record': collection<BoundItem>({
    title: 'Bound Congressional Record',
    group: 'Records & research',
    blurb: 'The permanent, re-paginated edition of the Record, back to 1873.',
    sub: {
      param: 'year',
      name: 'Year',
      options: [['', 'Any year'], ...Array.from({ length: new Date().getFullYear() - 1873 }, (_, i) => String(new Date().getFullYear() - 1 - i)).map((y) => [y, y] as [string, string])],
    },
    list: async (d, { sub, offset, limit }) => {
      const r = await run<G.GetBoundCongressionalRecordsApiResponse>(
        d,
        sub
          ? api.endpoints.getBoundCongressionalRecordsByYear.initiate({ year: Number(sub), offset, limit }, sub0)
          : api.endpoints.getBoundCongressionalRecords.initiate({ offset, limit }, sub0),
      );
      return page(r, r.boundCongressionalRecord);
    },
    keyOf: (r, i) => `${r.date}-${r.volumeNumber}-${i}`,
    row: (r) => {
      const [y, m, dd] = String(r.date).split('-').map(Number);
      return {
        href: `/bound-congressional-record/${y}/${m}/${dd}`,
        num: `Vol. ${r.volumeNumber}`,
        title: longDay(r.date),
        meta: `${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`,
      };
    },
  }),

  crs: collection<CrsItem>({
    title: 'CRS reports',
    group: 'Records & research',
    blurb: 'Nonpartisan research reports and briefs from the Congressional Research Service.',
    list: async (d, { offset, limit }) => {
      const r = await run<G.GetCrsReportsApiResponse>(d, api.endpoints.getCrsReports.initiate({ offset, limit }, sub0));
      return page(r, r.CRSReports);
    },
    keyOf: (r) => String(r.id),
    row: (r) => ({
      href: `/crsreport/${r.id}`,
      num: r.id,
      title: r.title,
      meta: join(r.contentType, r.publishDate && `published ${day(r.publishDate)}`, r.version && `version ${r.version}`),
      side: r.status && r.status !== 'Active' ? <Pill>{r.status}</Pill> : null,
    }),
  }),

  congresses: collection<CongressItem>({
    title: 'Congresses & sessions',
    group: 'Records & research',
    blurb: 'Every Congress with its years and session dates.',
    pageSize: 250,
    list: async (d, { offset, limit }) => {
      const r = await run<G.GetCongressesApiResponse>(d, api.endpoints.getCongresses.initiate({ offset, limit }, sub0));
      return page(r, r.congresses);
    },
    keyOf: (c) => String(c.name),
    row: (c) => {
      const n = Number(String(c.url).match(/congress\/(\d+)/)?.[1]) || null;
      const sessions = uniqBy(c.sessions || [], (s) => s.number).map(
        (s) => `Session ${s.number}${s.type === 'S' ? ' (special)' : ''}: ${day(s.startDate)}${s.endDate ? ' – ' + day(s.endDate) : ' – present'}`,
      );
      return {
        href: n ? withParams('/', { congress: n }) : null,
        num: `${c.startYear}–${c.endYear}`,
        title: c.name,
        meta: sessions.join(' · '),
      };
    },
  }),
};

// Hub cards that point at existing pages rather than a collection.
export const LINKS: Record<string, { title: string; blurb: string; href: string }[]> = {
  Legislation: [
    { title: 'Bills & resolutions', blurb: 'All bills and resolutions, with status, supporters and votes.', href: '/' },
    { title: 'Laws', blurb: 'Bills that became public or private law.', href: '/?type=law' },
  ],
  People: [{ title: 'Members', blurb: 'Senators and representatives by state, with their sponsored bills.', href: '/members' }],
};
export const GROUPS = ['Legislation', 'Senate business', 'Committees', 'Communications', 'Records & research', 'People'];
