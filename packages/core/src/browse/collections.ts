import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { amdtLabel, clip, congressFirstYear, currentCongress, dateTime, day, join, label, lc, legLabel, listDate, longDay, ordinal, plural, stripTags, TYPE_LABEL, uniqBy, titleCase } from '../format';
import { billHref, houseVoteHref, withParams } from '../routes';
import type { AppDispatch } from '../store';
import { amendmentPhrase, nominationPhrase } from './outcomes';
import { recordPages } from './record';
import { amendmentOutcome, cmteNames, latestLine, lines, meetingStatusTag, nominationId, nominationStatus, treatyHref, voteResultTone, type RowConfig } from './rows';

// Every congress.gov collection outside bills and members (the COLLECTIONS registry). One
// generic list page per entry (/browse/{key}), all calls through the generated endpoints.
// Rows are plain data (./rows); the apps draw them, and add each collection's charts
// (apps/web/components/browse/viz, keyed by collection in COLLECTION_VIZ).

type Item<R, K extends keyof NonNullable<R>> = NonNullable<NonNullable<R>[K]> extends readonly (infer U)[] ? U : never;
type Chamber = 'house' | 'senate' | 'joint';
const chamberOf = (s: unknown) => lc(s) as Chamber;

/** force: a forced refetch (pull to refresh), past RTK Query's cache and the proxy's. */
export type ListArgs = { congress: number; sub: string; offset: number; limit: number; force?: boolean };
export type ListResult<T> = { items: T[]; total: number };

export type Collection<T = unknown, D = unknown> = RowConfig<T, D> & {
  title: string;
  /** Column heads of the results table: number, title, status. */
  head: [string, string, string];
  blurb: string;
  /** What one of its rows is called, singular and plural, for the list's count line. */
  nouns: [string, string];
  /** The matching page on congress.gov (header link); congress.gov's home when unset. */
  site?: string;
  minCongress?: number; // has a Congress filter, from this Congress on
  sub?: { param: string; name: string; options: [string, string][] };
  pageSize?: number;
  /** The page shows all of the collection, however many requests that takes: no count, no pager. */
  whole?: boolean;
  /** The label of the page's filter, when it isn't "Filter this page". */
  filterLabel?: string;
  note?: string;
  sortPage?: (a: T, b: T) => number;
  list: (dispatch: AppDispatch, a: ListArgs) => Promise<ListResult<T>>;
};

// Build a typed collection (keeps T/D inferred inside each entry).
const collection = <T, D = never>(c: Collection<T, D>) => c as unknown as Collection;
const run = <R>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as { unwrap: () => Promise<R> }).unwrap();
// A list with no count from congress.gov: `total` is then only the items in hand.
const uncounted = new WeakSet<ListResult<unknown>>();
/** Whether congress.gov counted this list, so `total` is all of it. */
export const isCounted = (r: ListResult<unknown>) => !uncounted.has(r);
const page = <R extends { pagination?: { count?: number } }, T>(r: R, items: T[] | undefined): ListResult<T> => {
  const result = { items: items || [], total: r.pagination?.count ?? items?.length ?? 0 };
  if (r.pagination?.count === undefined) uncounted.add(result);
  return result;
};
/**
 * All of a `whole` collection, a full page at a time. Counted as its first page was.
 */
export async function wholeList(col: Collection, dispatch: AppDispatch, a: Omit<ListArgs, 'offset' | 'limit'> & { limit: number }) {
  const first = await col.list(dispatch, { ...a, offset: 0 });
  const items = [...first.items];
  let last = first.items.length;
  // With no count, a full page means there may be another. Eight pages is far past any Congress.
  for (let p = 1; p < 8 && (isCounted(first) ? items.length < first.total : last === a.limit); p++) {
    const next = await col.list(dispatch, { ...a, offset: p * a.limit });
    last = next.items.length;
    if (!last) break;
    items.push(...next.items);
  }
  const result = { items, total: isCounted(first) ? first.total : items.length };
  if (!isCounted(first)) uncounted.add(result);
  return result;
}
const chamberSub = (extra: [string, string][] = []) => ({ param: 'chamber', name: 'Chamber', options: [['', 'Both chambers'], ['house', 'House'], ['senate', 'Senate'], ...extra] as [string, string][] });
const sub0 = { subscribe: false } as const;
const o = (force?: boolean) => ({ subscribe: false, forceRefetch: !!force }) as const;

// ---------- row words ----------

type MeetingItem = Item<G.GetCommitteeMeetingsByCongressApiResponse, 'committeeMeetings'>;

/**
 * A committee meeting as a row: its Eastern time, title, committees and type, or that it was
 * canceled or moved. `detail` is its record: undefined while loading, null if that failed.
 */
export function meetingRow(m: MeetingItem, detail?: G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse | null) {
  const md = detail?.committeeMeeting;
  const changed = /cancel/i.test(md?.meetingStatus || '') ? 'Canceled' : ['Postponed', 'Rescheduled'].find((w) => lc(md?.meetingStatus).includes(lc(w)));
  const when = easternDay(md?.date);
  return {
    href: `/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`,
    num: easternTime(md?.date),
    title: md?.title,
    fallback: `Event ${m.eventId}`,
    line: committeeList(md?.committees),
    status: changed || md?.type,
    date: shortDate(when),
    day: when,
    at: when ? new Date(md!.date!).getTime() : undefined,
    unloaded: detail === null || undefined,
    search: [m.chamber],
    meta: join(dateTime(md?.date), md?.type, cmteNames(md?.committees)),
    side: [meetingStatusTag(md?.meetingStatus)],
  };
}

export const shortDate = (d?: string | null) => listDate(d, Date.now());
// The parts there are, as one line: a missing part is left out.
const line = (...parts: unknown[]) => parts.filter(Boolean).join(', ');
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const committeeName = (n?: string) => (n || '').replace(/ Committee$/, '');
// Semicolons, since some committees have commas in their names.
const committeeList = (list?: { name?: string }[]) => (list || []).map((c) => committeeName(c.name)).filter(Boolean).join('; ');
// "10:00 a.m.", in Washington.
const easternTime = (d?: string) => {
  const t = new Date(d || '');
  return isNaN(t.getTime())
    ? undefined
    : t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(/\s([AP])M$/, '\u00a0$1.m.').toLowerCase();
};
// The calendar day in Washington of a moment.
const easternDay = (d?: string) => {
  const t = new Date(d || '');
  return isNaN(t.getTime()) ? undefined : t.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
};
// How a bill summary starts. CRS opens each with the bill's title in bold, which the row already has.
const summaryStart = (html?: string) => clip(stripTags(String(html || '').replace(/^\s*<p>\s*<(strong|b)>[^<]*<\/\1>\s*<\/p>/i, '')).trim(), 300);
const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

// ---------- row configs reused by detail pages ----------

type NominationItem = Item<G.GetNominationsByCongressApiResponse, 'nominations'>;
export const nominationRows: RowConfig<NominationItem> = {
  keyOf: (n) => `${n.congress}-${nominationId(n)}`,
  row: (n) => {
    const [status, cls] = nominationStatus(n);
    const military = n.nominationType?.isMilitary;
    const title = n.description || (military && n.organization ? `${n.organization} nominations, list of officers` : n.organization || 'Nomination');
    const under = line(n.organization, military && 'military');
    return {
      href: `/nomination/${n.congress}/${nominationId(n)}`,
      num: n.citation || `PN${n.number}`,
      // Military and Coast Guard lists have no description.
      title,
      line: under === title ? undefined : under,
      status: nominationPhrase(n.latestAction?.text),
      date: shortDate(n.latestAction?.actionDate),
      meta: lines(join(n.organization, n.receivedDate && `received ${day(n.receivedDate)}`), latestLine(n.latestAction)),
      search: [n.organization, n.latestAction?.text],
      side: [...(n.nominationType?.isMilitary ? [{ label: 'Military' }] : []), { label: status, tone: cls }],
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
    const bills = uniqBy((rd?.associatedBill || []).map((b) => label(b.type, b.number)), (x) => x);
    const part = Number(r.part) > 1 && `part ${r.part}`;
    return {
      href: `/committee-report/${r.congress}/${lc(r.type)}/${r.number}`,
      num: r.citation,
      title: rd?.title && titleCase(rd.title),
      fallback: `Report ${r.number}`,
      line: capital(line(bills.length > 0 && `accompanies ${bills.join(' and ')}`, rd?.isConferenceReport && 'conference report', part)),
      date: shortDate(rd?.issueDate),
      meta: join(rd && day(rd.issueDate), cmteNames(rd?.committees), part),
      side: rd?.isConferenceReport ? [{ label: 'Conference' }] : [],
    };
  },
};

type CommItem = { congress?: number; number?: number | string; communicationType?: { code?: string; name?: string }; referralDate?: string; url?: string };
type CommDetail = {
  reportNature?: string; abstract?: string; submittingOfficial?: string; submittingAgency?: string; congressionalRecordDate?: string; isRulemaking?: string | boolean; committees?: { name?: string }[];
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
    row: (c, cd) => {
      const rulemaking = String(cd?.isRulemaking) === 'True' || cd?.isRulemaking === true;
      return {
        href: `/${prefix}/${c.congress}/${lc(c.communicationType?.code)}/${c.number}`,
        num: [c.communicationType?.code, c.number].filter(Boolean).join('-'),
        title: cd && clip(cd.reportNature || cd.abstract),
        fallback: c.communicationType?.name,
        // The API names no agency or official on Senate communications.
        line: capital(line(cd?.submittingOfficial, cd?.submittingAgency, rulemaking && 'rulemaking')),
        status: committeeList(cd?.committees),
        date: shortDate(cd?.congressionalRecordDate || c.referralDate),
        meta: join(cd?.submittingAgency, cd?.congressionalRecordDate && `received ${day(cd.congressionalRecordDate)}`, c.referralDate && `referred ${day(c.referralDate)}`, cmteNames(cd?.committees)),
        side: rulemaking ? [{ label: 'Rulemaking' }] : [],
      };
    },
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
type HearingItem = Item<G.GetHearingsByCongressApiResponse, 'hearings'>;
type RequirementItem = Item<G.GetHouseRequirementsApiResponse, 'houseRequirements'>;
type DailyItem = Item<G.GetDailyCongressionalRecordsApiResponse, 'dailyCongressionalRecord'>;
type BoundItem = Item<G.GetBoundCongressionalRecordsApiResponse, 'boundCongressionalRecord'>;
type CrsItem = Item<G.GetCrsReportsApiResponse, 'CRSReports'>;
type CongressItem = Item<G.GetCongressesApiResponse, 'congresses'>;
type SummaryItem = Item<G.GetSummariesByCongressApiResponse, 'summaries'>;

export { treatyHref };

export const COLLECTIONS: Record<string, Collection> = {
  amendments: collection<AmendmentItem, G.GetAmendmentApiResponse>({
    title: 'Amendments',
    nouns: ['amendment', 'amendments'],
    head: ['Amendment', 'Purpose · latest action', 'Outcome'],
    blurb: 'House and Senate amendments to bills, resolutions, treaties and other amendments.',
    minCongress: 97,
    sub: { param: 'type', name: 'Offered in', options: [['', 'All amendments'], ['hamdt', 'House amendments'], ['samdt', 'Senate amendments'], ['suamdt', 'Senate unprinted']] },
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetAmendmentsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getAmendmentsByCongressAndType.initiate({ congress, amendmentType: sub, offset, limit }, o(force))
          : api.endpoints.getAmendmentsByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.amendments);
    },
    keyOf: (a) => `${a.congress}-${lc(a.type)}-${a.number}`,
    // What it amends (and, for most Senate amendments, the purpose) is only in the detail.
    enrich: (a) => (d) =>
      run(d, api.endpoints.getAmendment.initiate({ congress: Number(a.congress), amendmentType: lc(a.type), amendmentNumber: String(a.number) }, sub0)),
    row: (a, d) => {
      const ad = d?.amendment;
      const treaty = ad?.amendedTreaty;
      const treatyLabel = treaty && `Treaty Doc. ${treaty.congress}-${treaty.treatyNumber ?? treaty.number}`;
      const bill = ad?.amendedBill;
      const amended = ad?.amendedAmendment;
      const target = bill ? legLabel(bill.type, bill.number) : amended ? legLabel(amended.type, amended.number) : treatyLabel;
      const targetTitle = (bill || amended)?.title;
      // An amendment to an amendment also names the bill; what it amends is the amendment.
      const amends = amended ? legLabel(amended.type, amended.number) : target;
      const title =
        a.description || a.purpose || ad?.purpose || ad?.description || (target ? `Amendment to ${target}${targetTitle ? ': ' + targetTitle : ''}` : null);
      const outcome = amendmentOutcome(a.latestAction?.text);
      return {
        href: `/amendment/${a.congress}/${lc(a.type)}/${a.number}`,
        num: amdtLabel(a.type, a.number),
        title,
        fallback: `Amendment ${a.number}`,
        line: amends && !title?.startsWith(`Amendment to ${amends}`) ? `Amends ${amends}` : undefined,
        status: amendmentPhrase(a.latestAction?.text),
        date: shortDate(a.latestAction?.actionDate),
        meta: lines(ad?.sponsors?.[0]?.fullName, latestLine(a.latestAction)),
        search: [ad?.sponsors?.[0]?.fullName, a.latestAction?.text],
        side: outcome ? [{ label: outcome[0], tone: outcome[1] }] : [],
      };
    },
  }),

  summaries: collection<SummaryItem>({
    title: 'Bill summaries',
    nouns: ['summary', 'summaries'],
    head: ['Bill', 'Summary', ''],
    blurb: 'Plain accounts of what each bill does, written by the Congressional Research Service.',
    minCongress: 93,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ...Object.entries(TYPE_LABEL)] },
    list: async (d, { congress, sub, offset, limit, force }) => {
      // Without fromDateTime this endpoint only returns the last day's updates.
      const extra = { sort: 'updateDate desc', fromDateTime: `${congressFirstYear(congress)}-01-01T00:00:00Z`, offset, limit };
      const r = await run<G.GetSummariesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getSummariesByCongressAndBillType.initiate({ congress, billType: sub as never, ...extra }, o(force))
          : api.endpoints.getSummariesByCongress.initiate({ congress, ...extra }, o(force)),
      );
      return page(r, r.summaries);
    },
    keyOf: (s, i) => `${s.bill?.congress}-${s.bill?.type}-${s.bill?.number}-${s.versionCode}-${i}`,
    row: (s) => ({
      href: billHref(s.bill?.congress, s.bill?.type, s.bill?.number),
      num: label(s.bill?.type, s.bill?.number),
      title: s.bill?.title,
      line: summaryStart(s.text),
      status: s.actionDesc,
      date: shortDate(s.actionDate),
      meta: [[{ bold: s.actionDesc || '' }, ` · ${day(s.actionDate)}`], [summaryStart(s.text)]],
      search: [s.actionDesc, stripTags(s.text)],
    }),
  }),

  'house-votes': collection<HouseVoteItem, G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse>({
    title: 'House roll-call votes',
    nouns: ['roll call', 'roll calls'],
    head: ['Roll call', 'Question', 'Result'],
    blurb: 'Every recorded vote in the House, with how each member voted. Available from the 115th Congress (2017).',
    minCongress: 115,
    sub: { param: 'session', name: 'Session', options: [['', 'Both sessions'], ['1', '1st session'], ['2', '2nd session']] },
    note: 'Sorted by date within each page.',
    sortPage: (a, b) => String(b.startDate).localeCompare(String(a.startDate)),
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetHouseVotesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: Number(sub) as 1 | 2, offset, limit }, o(force))
          : api.endpoints.getHouseVotesByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.houseRollCallVotes);
    },
    keyOf: (v) => `${v.congress}-${v.sessionNumber}-${v.rollCallNumber}`,
    enrich: (v) => (d) =>
      run(d, api.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress: Number(v.congress), session: Number(v.sessionNumber) as 1 | 2, voteNumber: Number(v.rollCallNumber) }, sub0)),
    row: (v, d) => {
      const q = d?.houseRollCallVote?.voteQuestion;
      return {
        href: houseVoteHref(v.congress, v.sessionNumber, v.rollCallNumber),
        num: `Roll ${v.rollCallNumber}`,
        title: q,
        fallback: v.voteType,
        // Plain text: the whole row is already a link.
        meta: join(v.legislationType && legLabel(v.legislationType, v.legislationNumber), dateTime(v.startDate), v.voteType),
        search: [v.legislationType && legLabel(v.legislationType, v.legislationNumber), v.voteType],
        side: [{ label: v.result || '', tone: voteResultTone(v.result) }],
      };
    },
  }),

  nominations: collection<NominationItem, unknown>({
    title: 'Nominations',
    nouns: ['nomination', 'nominations'],
    site: 'https://www.congress.gov/nominations',
    head: ['Citation', 'Nomination · latest action', 'Status'],
    blurb: 'Judges, ambassadors, officials and officers the President has named, and what the Senate did.',
    minCongress: 100,
    list: async (d, { congress, offset, limit, force }) => {
      const r = await run<G.GetNominationsByCongressApiResponse>(d, api.endpoints.getNominationsByCongress.initiate({ congress, offset, limit }, o(force)));
      return page(r, r.nominations);
    },
    ...nominationRows,
  }),

  treaties: collection<TreatyItem, G.GetTreatyByCongressAndNumberApiResponse>({
    title: 'Treaties',
    nouns: ['treaty', 'treaties'],
    head: ['Treaty doc.', 'Title', 'Status'],
    blurb: 'Agreements the President has sent to the Senate, which must approve them by a two-thirds vote.',
    minCongress: 90,
    list: async (d, { congress, offset, limit, force }) => {
      const r = await run<G.GetTreatiesByCongressApiResponse>(d, api.endpoints.getTreatiesByCongress.initiate({ congress, offset, limit }, o(force)));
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
      // Only a detail that loaded can say there is no title.
      const fallback = td && !short ? 'Title not yet published on congress.gov' : t.topic;
      const transmitted = t.transmittedDate || td?.transmittedDate;
      return {
        href: treatyHref(t.congressReceived, t.number, t.suffix),
        num: `Treaty Doc. ${t.congressReceived}-${t.number}${t.suffix || ''}`,
        title: short,
        fallback,
        line: (short || fallback) === t.topic ? undefined : t.topic,
        status: td?.inForceDate ? 'In force' : transmitted ? 'Transmitted' : 'Received',
        date: shortDate(td?.inForceDate || transmitted),
        meta: join(t.topic, t.transmittedDate && `transmitted ${day(t.transmittedDate)}`, (td?.countriesParties || []).map((c) => c.name).join(', ')),
        side: td?.inForceDate ? [{ label: 'In force', tone: 'law' }] : [],
      };
    },
  }),

  committees: collection<CommitteeItem>({
    title: 'Committees',
    nouns: ['committee', 'committees'],
    site: 'https://www.congress.gov/committees',
    head: ['Chamber', 'Committee', ''],
    blurb: 'Where bills are studied, changed and voted on before they reach the floor.',
    minCongress: 113,
    pageSize: 250,
    whole: true,
    sub: chamberSub([['joint', 'Joint']]),
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetCommitteesByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteesByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, o(force))
          : api.endpoints.getCommitteesByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.committees);
    },
    sortPage: (a, b) =>
      String(a.chamber).localeCompare(String(b.chamber)) || (a.parent ? 1 : 0) - (b.parent ? 1 : 0) || String(a.name).localeCompare(String(b.name)),
    keyOf: (c) => String(c.systemCode),
    row: (c) => ({
      href: `/committee/${lc(c.chamber)}/${c.systemCode}`,
      num: c.chamber,
      title: committeeName(c.name),
      line: c.parent && `Subcommittee of ${committeeName(c.parent.name)}`,
      chamber: c.chamber,
      parent: c.parent?.systemCode,
      standing: c.committeeTypeCode === 'Standing',
      meta: join(c.committeeTypeCode, c.parent && `Subcommittee of ${c.parent.name}`),
    }),
  }),

  reports: collection<ReportItem, ReportDetail>({
    title: 'Committee reports',
    nouns: ['committee report', 'committee reports'],
    head: ['Citation', 'Report', ''],
    blurb: 'Reports that accompany legislation out of committee, plus Senate executive reports.',
    minCongress: 104,
    sub: { param: 'type', name: 'Type', options: [['', 'All reports'], ['hrpt', 'House reports'], ['srpt', 'Senate reports'], ['erpt', 'Executive reports']] },
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetCommitteeReportByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteeReportsByCongressAndType.initiate({ congress, reportType: reportType(sub), offset, limit }, o(force))
          : api.endpoints.getCommitteeReportByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.reports);
    },
    ...reportRows,
  }),

  prints: collection<PrintItem, G.GetCommitteePrintByCongressChamberAndJacketNumberApiResponse>({
    title: 'Committee prints',
    nouns: ['committee print', 'committee prints'],
    head: ['Print', 'Title', ''],
    blurb: 'Draft text, staff studies and other papers a committee has printed for its own use.',
    minCongress: 97,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetCommitteePrintsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteePrintsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, o(force))
          : api.endpoints.getCommitteePrintsByCongress.initiate({ congress, offset, limit }, o(force)),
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
        num: pd?.citation || `${p.chamber} print`,
        title: pd?.title && titleCase(pd.title),
        fallback: `Jacket ${p.jacketNumber}`,
        line: p.chamber,
        date: p.congress ? `${ordinal(Number(p.congress))} Congress` : undefined,
        meta: join(cmteNames(pd?.committees), (pd?.associatedBills || []).map((b) => label(b.type, b.number)).join(', ')),
      };
    },
  }),

  meetings: collection<MeetingItem, G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse>({
    title: 'Committee meetings',
    nouns: ['meeting', 'meetings'],
    head: ['Chamber', 'Meeting', 'Status'],
    blurb: 'Hearings, markups and business meetings, with witnesses and documents. Times are Eastern. The list shows the most recently updated meetings.',
    minCongress: 113,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetCommitteeMeetingsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getCommitteeMeetingsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, o(force))
          : api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.committeeMeetings);
    },
    keyOf: (m) => String(m.eventId),
    enrich: (m) => (d) =>
      run(d, api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: chamberOf(m.chamber), eventId: String(m.eventId) }, sub0)),
    row: (m, d) => meetingRow(m, d),
  }),

  hearings: collection<HearingItem, G.GetHearingByCongressChamberAndJacketNumberApiResponse>({
    title: 'Published hearings',
    nouns: ['hearing', 'hearings'],
    head: ['Citation', 'Hearing', ''],
    blurb: 'Printed transcripts of what witnesses and members said.',
    minCongress: 99,
    sub: chamberSub(),
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetHearingsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHearingsByCongressAndChamber.initiate({ congress, chamber: chamberOf(sub), offset, limit }, o(force))
          : api.endpoints.getHearingsByCongress.initiate({ congress, offset, limit }, o(force)),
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
        line: line(h.chamber, h.jacketNumber && `jacket ${h.jacketNumber}`),
        date: shortDate((hd?.dates || []).map((x) => String(x.date || '')).sort().at(-1)),
        meta: join((hd?.dates || []).map((x) => day(x.date)).join(', '), cmteNames(hd?.committees)),
      };
    },
  }),

  'house-communications': collection<CommItem, CommDetail>({
    title: 'House communications',
    nouns: ['communication', 'communications'],
    head: ['Number', 'Communication', ''],
    blurb: 'Letters, reports and notices that agencies have sent to the House.',
    minCongress: 112,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ['ec', 'Executive communications'], ['pm', 'Presidential messages'], ['ml', 'Memorials'], ['pt', 'Petitions']] },
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetHouseCommunicationsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getHouseCommunicationsByCongressAndType.initiate({ congress, communicationType: sub as 'ec', offset, limit }, o(force))
          : api.endpoints.getHouseCommunicationsByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.houseCommunications);
    },
    ...houseCommRows,
  }),

  'senate-communications': collection<CommItem, CommDetail>({
    title: 'Senate communications',
    nouns: ['communication', 'communications'],
    head: ['Number', 'Communication', ''],
    blurb: 'Letters, reports and notices that agencies have sent to the Senate.',
    minCongress: 114,
    sub: { param: 'type', name: 'Type', options: [['', 'All types'], ['ec', 'Executive communications'], ['pm', 'Presidential messages'], ['pom', 'Petitions & memorials']] },
    list: async (d, { congress, sub, offset, limit, force }) => {
      const r = await run<G.GetSenateCommunicationsByCongressApiResponse>(
        d,
        sub
          ? api.endpoints.getSenateCommunicationsByCongressAndType.initiate({ congress, communicationType: sub as 'ec', offset, limit }, o(force))
          : api.endpoints.getSenateCommunicationsByCongress.initiate({ congress, offset, limit }, o(force)),
      );
      return page(r, r.senateCommunications);
    },
    ...senateCommRows,
  }),

  requirements: collection<RequirementItem, G.GetHouseRequirementByNumberApiResponse>({
    title: 'Reporting requirements',
    nouns: ['requirement', 'requirements'],
    head: ['Number', 'Requirement', 'Status'],
    blurb: 'Reports that agencies are required by law to send the House, and how often.',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetHouseRequirementsApiResponse>(d, api.endpoints.getHouseRequirements.initiate({ offset, limit }, o(force)));
      return page(r, r.houseRequirements);
    },
    keyOf: (r) => String(r.number),
    enrich: (r) => (d) => run(d, api.endpoints.getHouseRequirementByNumber.initiate({ requirementNumber: Number(r.number) }, sub0)),
    row: (r, d) => {
      const rd = d?.houseRequirement;
      return {
        href: `/house-requirement/${r.number}`,
        num: String(r.number),
        title: rd?.nature && clip(rd.nature),
        fallback: `Requirement ${r.number}`,
        line: rd?.submittingAgency,
        status: rd?.activeRecord === undefined ? undefined : rd.activeRecord ? 'Active' : 'Inactive',
        meta: join(rd?.submittingAgency, rd?.frequency),
        side: rd && !rd.activeRecord ? [{ label: 'Inactive' }] : [],
      };
    },
  }),

  'daily-record': collection<DailyItem, G.GetDailyCongressionalRecordIssueApiResponse>({
    title: 'Daily Record',
    nouns: ['issue', 'issues'],
    site: 'https://www.congress.gov/congressional-record',
    head: ['Issue', 'Date', ''],
    blurb: 'What was said and done on the floor, printed the next morning.',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetDailyCongressionalRecordsApiResponse>(d, api.endpoints.getDailyCongressionalRecords.initiate({ offset, limit }, o(force)));
      return page(r, r.dailyCongressionalRecord);
    },
    keyOf: (r) => `${r.volumeNumber}-${r.issueNumber}`,
    enrich: (r) => (d) => run(d, api.endpoints.getDailyCongressionalRecordIssue.initiate({ volumeNumber: Number(r.volumeNumber), issueNumber: Number(r.issueNumber) }, sub0)),
    row: (r, d) => {
      const parts = d?.issue && recordPages(d.issue);
      const pages = parts && Object.values(parts).reduce((a, b) => a + b, 0);
      return {
        href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
        num: `Vol. ${r.volumeNumber}, No. ${r.issueNumber}`,
        title: longDay(r.issueDate),
        line: line(parts?.house && `House ${plural(parts.house, 'page')}`, parts?.senate && `Senate ${plural(parts.senate, 'page')}`),
        meta: join(`${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`, pages && `${pages} pages`),
      };
    },
  }),

  'bound-record': collection<BoundItem>({
    title: 'Bound Record',
    nouns: ['entry', 'entries'],
    site: 'https://www.congress.gov/congressional-record',
    head: ['Volume', 'Date', ''],
    blurb: 'The permanent, re-paginated edition of the Record, back to 1873.',
    sub: {
      param: 'year',
      name: 'Year',
      options: [['', 'Any year'], ...Array.from({ length: new Date().getFullYear() - 1873 }, (_, i) => String(new Date().getFullYear() - 1 - i)).map((y) => [y, y] as [string, string])],
    },
    list: async (d, { sub, offset, limit, force }) => {
      const r = await run<G.GetBoundCongressionalRecordsApiResponse>(
        d,
        sub
          ? api.endpoints.getBoundCongressionalRecordsByYear.initiate({ year: Number(sub), offset, limit }, o(force))
          : api.endpoints.getBoundCongressionalRecords.initiate({ offset, limit }, o(force)),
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
        line: `${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`,
        meta: `${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`,
      };
    },
  }),

  crs: collection<CrsItem>({
    title: 'CRS reports',
    nouns: ['report', 'reports'],
    site: 'https://crsreports.congress.gov/',
    head: ['Report', 'Title', 'Status'],
    blurb: 'Nonpartisan research from the Congressional Research Service.',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetCrsReportsApiResponse>(d, api.endpoints.getCrsReports.initiate({ offset, limit }, o(force)));
      return page(r, r.CRSReports);
    },
    keyOf: (r) => String(r.id),
    row: (r) => ({
      href: `/crsreport/${r.id}`,
      num: r.id,
      title: r.title,
      line: r.contentType?.replace(/s$/, ''),
      status: r.status,
      date: shortDate(r.publishDate),
      meta: join(r.contentType, r.publishDate && `published ${day(r.publishDate)}`, r.version && `version ${r.version}`),
      side: r.status && r.status !== 'Active' ? [{ label: r.status }] : [],
    }),
  }),

  congresses: collection<CongressItem>({
    title: 'Congresses',
    nouns: ['Congress', 'Congresses'],
    head: ['Years', 'Congress', ''],
    blurb: 'Every Congress since 1789. Each one lasts two years.',
    pageSize: 250,
    whole: true,
    filterLabel: 'Number or year',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetCongressesApiResponse>(d, api.endpoints.getCongresses.initiate({ offset, limit }, o(force)));
      return page(r, r.congresses);
    },
    keyOf: (c) => String(c.name),
    row: (c) => {
      const n = Number(String(c.url).match(/congress\/(\d+)/)?.[1]) || null;
      const sessions = uniqBy(c.sessions || [], (s) => s.number).map(
        (s) => `Session ${s.number}${s.type === 'S' ? ' (special)' : ''}: ${day(s.startDate)}${s.endDate ? ' – ' + day(s.endDate) : ' – present'}`,
      );
      // Each chamber lists its own sessions, so count each once.
      const distinct = uniqBy(c.sessions || [], (s) => `${s.type}-${s.number ?? s.startDate}`);
      const special = distinct.filter((s) => s.type === 'S').length;
      const regular = distinct.length - special;
      const word = (x: number) => COUNT_WORDS[x] || String(x);
      return {
        href: n ? withParams('/', { congress: n }) : null,
        num: `${c.startYear} to ${c.endYear}`,
        title: c.name,
        line: capital(line(regular && `${word(regular)} regular session${regular === 1 ? '' : 's'}`.toLowerCase(), special && `${word(special).toLowerCase()} special`)),
        status: n === currentCongress() ? 'Current' : undefined,
        // "Number or year": the sessions' dates would match other years.
        match: `${c.name} ${c.startYear} to ${c.endYear}`,
        meta: sessions.join(' · '),
      };
    },
  }),
};
