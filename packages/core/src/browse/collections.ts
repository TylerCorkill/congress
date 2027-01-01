import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { amdtLabel, clip, congressFirstYear, currentCongress, dateTime, day, label, lc, legLabel, listDate, longDay, ordinal, plural, stripTags, TYPE_LABEL, uniqBy, titleCase } from '../format';
import { billHref, houseVoteHref, withParams } from '../routes';
import type { AppDispatch } from '../store';
import { amendmentPhrase, nominationPhrase } from './outcomes';
import { recordPages } from './record';
import { cmteNames, nominationId, treatyHref, type RowConfig } from './rows';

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

/** The URL param a collection's sub-filter writes. */
export type SubParam = 'chamber' | 'session' | 'type' | 'year';

export type Collection<T = unknown, D = unknown> = RowConfig<T, D> & {
  title: string;
  blurb: string;
  /** What one of its rows is called, singular and plural, for the list's count line. */
  nouns: [string, string];
  /** The matching page on congress.gov (header link); congress.gov's home when unset. */
  site?: string;
  minCongress?: number; // has a Congress filter, from this Congress on
  sub?: { param: SubParam; name: string; options: [string, string][] };
  pageSize?: number;
  /** The page shows all of the collection, however many requests that takes: no count, no pager. */
  whole?: boolean;
  /** The label of the page's filter, when it isn't "Filter this page". */
  filterLabel?: string;
  /** A heading over the filter and list, on a page that has another section above them. */
  heading?: string;
  /** Rows shown before "Show all", on a `whole` collection. */
  first?: number;
  note?: string;
  sortPage?: (a: T, b: T) => number;
  list: (dispatch: AppDispatch, a: ListArgs) => Promise<ListResult<T>>;
};

// Build a typed collection (keeps T/D inferred inside each entry).
const collection = <T, D = never>(c: Collection<T, D>) => ({ ...c, ...openable(c) }) as unknown as Collection;

// congress.gov leaves fields out. A part that isn't there is left out of the row, a row
// without everything its address needs opens nothing, and nothing is asked for about it.
const has = (v: unknown) => !!v || v === 0;
const at = (href: string, ...parts: unknown[]) => (parts.every(has) ? href : null);
const say = <V>(v: V, words: (v: V) => string) => (has(v) ? words(v) : undefined);
function openable<T, D>(c: RowConfig<T, D>): RowConfig<T, D> {
  const { row, enrich } = c;
  return enrich ? { ...c, enrich: (it) => (row(it).href ? enrich(it) : null) } : c;
}
const run = <R>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as { unwrap: () => Promise<R> }).unwrap();
// A list with no count from congress.gov: `total` is then only the items in hand.
const uncounted = new WeakSet<ListResult<unknown>>();
/** Whether congress.gov counted this list, so `total` is all of it. */
export const isCounted = (r: ListResult<unknown>) => !uncounted.has(r);
const page = <R extends { pagination?: { count?: number } }, T>(r: R, items: T[] | undefined): ListResult<T> => {
  // One record can come as an object instead of a list of one.
  const list = items == null ? [] : Array.isArray(items) ? items : [items];
  const result = { items: list, total: r.pagination?.count ?? list.length };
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
const chamberSub = (extra: [string, string][] = []): NonNullable<Collection['sub']> => ({ param: 'chamber', name: 'Chamber', options: [['', 'Both chambers'], ['house', 'House'], ['senate', 'Senate'], ...extra] as [string, string][] });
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
    href: at(`/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`, m.congress, m.chamber, m.eventId),
    num: easternTime(md?.date),
    title: md?.title,
    fallback: say(m.eventId, (x) => `Event ${x}`),
    line: committeeList(md?.committees),
    status: changed || md?.type,
    date: shortDate(when),
    day: when,
    at: when ? new Date(md!.date!).getTime() : undefined,
    unloaded: detail === null || undefined,
    search: [m.chamber, dateTime(md?.date), md?.type, cmteNames(md?.committees)],
  };
}

export const shortDate = (d?: string | null) => listDate(d, Date.now());
// The parts there are, as one line: a missing part is left out.
const line = (...parts: unknown[]) => parts.filter(Boolean).join(', ');
// "118th Congress, session 1".
const sitting = (congress: unknown, session: unknown) => {
  const s = line(Number(congress) > 0 && `${ordinal(Number(congress))} Congress`, has(session) && `session ${session}`);
  return s.charAt(0).toUpperCase() + s.slice(1);
};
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
export const nominationRows = openable<NominationItem, unknown>({
  keyOf: (n) => `${n.congress}-${nominationId(n)}`,
  row: (n) => {
    const military = n.nominationType?.isMilitary;
    const title = n.description || (military && n.organization ? `${n.organization} nominations, list of officers` : n.organization || 'Nomination');
    const under = line(n.organization, military && 'military');
    return {
      href: at(`/nomination/${n.congress}/${nominationId(n)}`, n.congress, n.url || n.number),
      num: n.citation || say(n.number, (x) => `PN${x}`),
      // Military and Coast Guard lists have no description.
      title,
      line: under === title ? undefined : under,
      status: nominationPhrase(n.latestAction?.text),
      date: shortDate(n.latestAction?.actionDate),
      search: [n.organization, n.latestAction?.text],
    };
  },
});

type ReportItem = Item<G.GetCommitteeReportByCongressApiResponse, 'reports'>;
type ReportDetail = G.GetCommitteeReportByCongressTypeAndNumberApiResponse;
const reportType = (t: unknown) => lc(t) as 'hrpt' | 'srpt' | 'erpt';
export const reportRows = openable<ReportItem, ReportDetail>({
  keyOf: (r) => `${r.congress}-${lc(r.type)}-${r.number}-${r.part}`,
  enrich: (r) => (d) =>
    run(d, api.endpoints.getCommitteeReportByCongressTypeAndNumber.initiate({ congress: Number(r.congress), reportType: reportType(r.type), reportNumber: Number(r.number) }, sub0)),
  row: (r, d) => {
    const rd = d?.committeeReports?.[0];
    const bills = uniqBy((rd?.associatedBill || []).map((b) => label(b.type, b.number)), (x) => x);
    const part = Number(r.part) > 1 && `part ${r.part}`;
    return {
      href: at(`/committee-report/${r.congress}/${lc(r.type)}/${r.number}`, r.congress, r.type, r.number),
      num: r.citation,
      title: rd?.title && titleCase(rd.title),
      fallback: say(r.number, (x) => `Report ${x}`),
      line: capital(line(bills.length > 0 && `accompanies ${bills.join(' and ')}`, rd?.isConferenceReport && 'conference report', part)),
      date: shortDate(rd?.issueDate),
      search: [rd && day(rd.issueDate), cmteNames(rd?.committees), part],
    };
  },
});

type CommItem = { congress?: number; number?: number | string; communicationType?: { code?: string; name?: string }; referralDate?: string; url?: string };
type CommDetail = {
  reportNature?: string; abstract?: string; submittingOfficial?: string; submittingAgency?: string; congressionalRecordDate?: string; isRulemaking?: string | boolean; committees?: { name?: string }[];
};
function communicationRows(prefix: 'house-communication' | 'senate-communication'): RowConfig<CommItem, CommDetail> {
  return openable<CommItem, CommDetail>({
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
        href: at(`/${prefix}/${c.congress}/${lc(c.communicationType?.code)}/${c.number}`, c.congress, c.communicationType?.code, c.number),
        num: [c.communicationType?.code, c.number].filter(Boolean).join('-'),
        title: cd && clip(cd.reportNature || cd.abstract),
        fallback: c.communicationType?.name,
        // The API names no agency or official on Senate communications.
        line: capital(line(cd?.submittingOfficial, cd?.submittingAgency, rulemaking && 'rulemaking')),
        status: committeeList(cd?.committees),
        date: shortDate(cd?.congressionalRecordDate || c.referralDate),
        search: [cd?.submittingAgency, cd?.congressionalRecordDate && `received ${day(cd.congressionalRecordDate)}`, c.referralDate && `referred ${day(c.referralDate)}`, cmteNames(cd?.committees)],
      };
    },
  });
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
      return {
        href: at(`/amendment/${a.congress}/${lc(a.type)}/${a.number}`, a.congress, a.type, a.number),
        num: say(a.number, (x) => amdtLabel(a.type, x)),
        title,
        fallback: say(a.number, (x) => `Amendment ${x}`),
        line: amends && !title?.startsWith(`Amendment to ${amends}`) ? `Amends ${amends}` : undefined,
        status: amendmentPhrase(a.latestAction?.text),
        date: shortDate(a.latestAction?.actionDate),
        search: [ad?.sponsors?.[0]?.fullName, a.latestAction?.text],
      };
    },
  }),

  summaries: collection<SummaryItem>({
    title: 'Bill summaries',
    nouns: ['summary', 'summaries'],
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
      href: at(billHref(s.bill?.congress, s.bill?.type, s.bill?.number), s.bill?.congress, s.bill?.type, s.bill?.number),
      num: say(s.bill?.number, (x) => label(s.bill?.type, x)),
      title: s.bill?.title,
      line: summaryStart(s.text),
      status: s.actionDesc,
      date: shortDate(s.actionDate),
      search: [s.actionDesc, stripTags(s.text)],
    }),
  }),

  'house-votes': collection<HouseVoteItem, G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse>({
    title: 'House roll-call votes',
    nouns: ['roll call', 'roll calls'],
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
        href: at(houseVoteHref(v.congress, v.sessionNumber, v.rollCallNumber), v.congress, v.sessionNumber, v.rollCallNumber),
        num: say(v.rollCallNumber, (x) => `Roll ${x}`),
        title: q,
        fallback: v.voteType,
        search: [v.legislationType && legLabel(v.legislationType, v.legislationNumber), dateTime(v.startDate), v.voteType],
      };
    },
  }),

  nominations: collection<NominationItem, unknown>({
    title: 'Nominations',
    nouns: ['nomination', 'nominations'],
    heading: 'Latest action',
    site: 'https://www.congress.gov/nominations',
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
        href: at(treatyHref(t.congressReceived, t.number, t.suffix), t.congressReceived, t.number),
        num: say(t.number, (x) => `Treaty Doc. ${[t.congressReceived, x].filter(has).join('-')}${t.suffix || ''}`),
        title: short,
        fallback,
        line: (short || fallback) === t.topic ? undefined : t.topic,
        status: td?.inForceDate ? 'In force' : transmitted ? 'Transmitted' : 'Received',
        date: shortDate(td?.inForceDate || transmitted),
        search: [t.topic, t.transmittedDate && `transmitted ${day(t.transmittedDate)}`, (td?.countriesParties || []).map((c) => c.name).join(', ')],
      };
    },
  }),

  committees: collection<CommitteeItem>({
    title: 'Committees',
    nouns: ['committee', 'committees'],
    site: 'https://www.congress.gov/committees',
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
      href: at(`/committee/${lc(c.chamber)}/${c.systemCode}`, c.chamber, c.systemCode),
      num: c.chamber,
      title: committeeName(c.name),
      line: c.parent && `Subcommittee of ${committeeName(c.parent.name)}`,
      chamber: c.chamber,
      parent: c.parent?.systemCode,
      standing: c.committeeTypeCode === 'Standing',
      search: [c.committeeTypeCode, c.parent && `Subcommittee of ${c.parent.name}`],
    }),
  }),

  reports: collection<ReportItem, ReportDetail>({
    title: 'Committee reports',
    nouns: ['committee report', 'committee reports'],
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
        href: at(`/committee-print/${p.congress}/${lc(p.chamber)}/${p.jacketNumber}`, p.congress, p.chamber, p.jacketNumber),
        num: pd?.citation || say(p.chamber, (x) => `${x} print`),
        title: pd?.title && titleCase(pd.title),
        fallback: say(p.jacketNumber, (x) => `Jacket ${x}`),
        line: p.chamber,
        date: p.congress ? `${ordinal(Number(p.congress))} Congress` : undefined,
        search: [cmteNames(pd?.committees), (pd?.associatedBills || []).map((b) => label(b.type, b.number)).join(', ')],
      };
    },
  }),

  meetings: collection<MeetingItem, G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse>({
    title: 'Committee meetings',
    nouns: ['meeting', 'meetings'],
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
        href: at(`/hearing/${h.congress}/${lc(h.chamber)}/${h.jacketNumber}`, h.congress, h.chamber, h.jacketNumber),
        num: hd?.citation || [h.chamber, h.number && `#${h.number}`].filter(Boolean).join(' '),
        title: hd?.title,
        fallback: say(h.jacketNumber, (x) => `Jacket ${x}`),
        line: line(h.chamber, h.jacketNumber && `jacket ${h.jacketNumber}`),
        date: shortDate((hd?.dates || []).map((x) => String(x.date || '')).sort().at(-1)),
        search: [(hd?.dates || []).map((x) => day(x.date)).join(', '), cmteNames(hd?.committees)],
      };
    },
  }),

  'house-communications': collection<CommItem, CommDetail>({
    title: 'House communications',
    nouns: ['communication', 'communications'],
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
    blurb: 'Reports that agencies are required by law to send the House, and how often.',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetHouseRequirementsApiResponse>(d, api.endpoints.getHouseRequirements.initiate({ offset, limit }, o(force)));
      return page(r, r.houseRequirements);
    },
    keyOf: (r, i) => String(r.number ?? `row-${i}`),
    enrich: (r) => (d) => run(d, api.endpoints.getHouseRequirementByNumber.initiate({ requirementNumber: Number(r.number) }, sub0)),
    row: (r, d) => {
      const rd = d?.houseRequirement;
      return {
        href: at(`/house-requirement/${r.number}`, r.number),
        num: say(r.number, String),
        title: rd?.nature && clip(rd.nature),
        fallback: say(r.number, (x) => `Requirement ${x}`),
        line: rd?.submittingAgency,
        status: rd?.activeRecord === undefined ? undefined : rd.activeRecord ? 'Active' : 'Inactive',
        search: [rd?.submittingAgency, rd?.frequency],
      };
    },
  }),

  'daily-record': collection<DailyItem, G.GetDailyCongressionalRecordIssueApiResponse>({
    title: 'Daily Record',
    nouns: ['issue', 'issues'],
    heading: 'Issues',
    site: 'https://www.congress.gov/congressional-record',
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
        href: at(`/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`, r.volumeNumber, r.issueNumber),
        num: [say(r.volumeNumber, (x) => `Vol. ${x}`), say(r.issueNumber, (x) => `No. ${x}`)].filter(Boolean).join(', '),
        title: longDay(r.issueDate),
        line: line(parts?.house && `House ${plural(parts.house, 'page')}`, parts?.senate && `Senate ${plural(parts.senate, 'page')}`),
        search: [sitting(r.congress, r.sessionNumber), pages && `${pages} pages`],
      };
    },
  }),

  'bound-record': collection<BoundItem>({
    title: 'Bound Record',
    nouns: ['entry', 'entries'],
    site: 'https://www.congress.gov/congressional-record',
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
      const date = /^\d{4}-\d{2}-\d{2}/.test(String(r.date)) ? String(r.date).slice(0, 10) : undefined;
      const [y, m, dd] = (date || '').split('-').map(Number);
      return {
        href: at(`/bound-congressional-record/${y}/${m}/${dd}`, date),
        num: say(r.volumeNumber, (x) => `Vol. ${x}`),
        title: date && longDay(date),
        line: sitting(r.congress, r.sessionNumber),
      };
    },
  }),

  crs: collection<CrsItem>({
    title: 'CRS reports',
    nouns: ['report', 'reports'],
    site: 'https://crsreports.congress.gov/',
    blurb: 'Nonpartisan research from the Congressional Research Service.',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetCrsReportsApiResponse>(d, api.endpoints.getCrsReports.initiate({ offset, limit }, o(force)));
      return page(r, r.CRSReports);
    },
    keyOf: (r) => String(r.id),
    row: (r) => ({
      href: at(`/crsreport/${r.id}`, r.id),
      num: r.id,
      title: r.title,
      line: r.contentType?.replace(/s$/, ''),
      status: r.status,
      date: shortDate(r.publishDate),
      search: [r.contentType, r.publishDate && `published ${day(r.publishDate)}`, r.version && `version ${r.version}`],
    }),
  }),

  congresses: collection<CongressItem>({
    title: 'Congresses',
    nouns: ['Congress', 'Congresses'],
    first: 20,
    blurb: 'Every Congress since 1789. Each one lasts two years.',
    pageSize: 250,
    whole: true,
    filterLabel: 'Number or year',
    list: async (d, { offset, limit, force }) => {
      const r = await run<G.GetCongressesApiResponse>(d, api.endpoints.getCongresses.initiate({ offset, limit }, o(force)));
      return page(r, r.congresses);
    },
    keyOf: (c, i) => String(c.name ?? `row-${i}`),
    row: (c) => {
      const n = Number(String(c.url).match(/congress\/(\d+)/)?.[1]) || null;
      // Each chamber lists its own sessions, so count each once.
      const distinct = uniqBy(c.sessions || [], (s) => `${s.type}-${s.number ?? s.startDate}`);
      const special = distinct.filter((s) => s.type === 'S').length;
      const regular = distinct.length - special;
      const word = (x: number) => COUNT_WORDS[x] || String(x);
      const years = [c.startYear, c.endYear].filter(Boolean).join(' to ');
      return {
        href: n ? withParams('/', { congress: n }) : null,
        num: years,
        title: c.name,
        line: capital(line(regular && `${word(regular)} regular session${regular === 1 ? '' : 's'}`.toLowerCase(), special && `${word(special).toLowerCase()} special`)),
        status: n === currentCongress() ? 'Current' : undefined,
        // "Number or year": the sessions' dates would match other years.
        match: [c.name, years].filter(Boolean).join(' '),
      };
    },
  }),
};
