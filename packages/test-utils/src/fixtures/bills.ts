import type {
  GetBillActionsApiResponse,
  GetBillApiResponse,
  GetBillsByCongressApiResponse,
} from '@congress/api/generated';
import type { BillAction, BillDetail, BillListItem } from '@congress/api/types';

// Bill fixtures, typed against the generated envelopes (field names are the ones in
// packages/congress-api/openapi/observed.json). Each has a full variant (every optional
// field set) and a sparse one (only what the API always sends), to reach both sides of the
// `??` / `?.` branches. `*Envelope()` wraps records the way the API answers.

export const billListItem = (over: Partial<BillListItem> = {}): BillListItem => ({
  congress: 119,
  type: 'HR',
  number: '1',
  title: 'One Big Beautiful Bill Act',
  originChamber: 'House',
  originChamberCode: 'H',
  introducedDate: '2025-01-03',
  latestAction: { actionDate: '2025-07-04', text: 'Became Public Law No: 119-21.' },
  updateDate: '2025-07-05',
  updateDateIncludingText: '2025-07-06T01:00:00Z',
  url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json',
  ...over,
});

/** Only the fields the API always sends: no latestAction, origin chamber or update dates. */
export const billListItemSparse = (over: Partial<BillListItem> = {}): BillListItem => ({
  congress: 119,
  type: 'S',
  number: '2',
  title: 'A bill with little data',
  url: 'https://api.congress.gov/v3/bill/119/s/2?format=json',
  ...over,
});

export const billsEnvelope = (
  bills: BillListItem[] = [billListItem(), billListItemSparse()],
  over: Partial<GetBillsByCongressApiResponse> = {},
): GetBillsByCongressApiResponse => ({
  bills,
  pagination: { count: bills.length },
  request: { congress: '119', contentType: 'application/json', format: 'json' },
  ...over,
});

export const billDetail = (over: Partial<BillDetail> = {}): BillDetail => ({
  congress: 119,
  type: 'HR',
  number: '1',
  title: 'One Big Beautiful Bill Act',
  originChamber: 'House',
  originChamberCode: 'H',
  introducedDate: '2025-01-03',
  updateDate: '2025-07-05',
  updateDateIncludingText: '2025-07-06T01:00:00Z',
  legislationUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/1',
  policyArea: { name: 'Economics and Public Finance' },
  latestAction: { actionDate: '2025-07-04', text: 'Became Public Law No: 119-21.' },
  laws: [{ number: '119-21', type: 'Public Law' }],
  sponsors: [
    {
      bioguideId: 'A000375',
      district: 19,
      firstName: 'Jodey',
      middleName: 'C.',
      lastName: 'Arrington',
      fullName: 'Rep. Arrington, Jodey C. [R-TX-19]',
      isByRequest: 'N',
      party: 'R',
      state: 'TX',
      url: 'https://api.congress.gov/v3/member/A000375?format=json',
    },
  ],
  actions: { count: 3, url: 'https://api.congress.gov/v3/bill/119/hr/1/actions?format=json' },
  amendments: { count: 2, url: 'https://api.congress.gov/v3/bill/119/hr/1/amendments?format=json' },
  committees: { count: 1, url: 'https://api.congress.gov/v3/bill/119/hr/1/committees?format=json' },
  cosponsors: { count: 4, countIncludingWithdrawnCosponsors: 4, url: 'https://api.congress.gov/v3/bill/119/hr/1/cosponsors?format=json' },
  relatedBills: { count: 1, url: 'https://api.congress.gov/v3/bill/119/hr/1/relatedbills?format=json' },
  subjects: { count: 5, url: 'https://api.congress.gov/v3/bill/119/hr/1/subjects?format=json' },
  summaries: { count: 1, url: 'https://api.congress.gov/v3/bill/119/hr/1/summaries?format=json' },
  textVersions: { count: 2, url: 'https://api.congress.gov/v3/bill/119/hr/1/text?format=json' },
  titles: { count: 3, url: 'https://api.congress.gov/v3/bill/119/hr/1/titles?format=json' },
  cboCostEstimates: [{ description: 'As ordered reported', pubDate: '2025-05-01T00:00:00Z', title: 'Estimate for H.R. 1', url: 'https://www.cbo.gov/publication/1' }],
  committeeReports: [{ citation: 'H. Rept. 119-106', url: 'https://api.congress.gov/v3/committee-report/119/hrpt/106?format=json' }],
  constitutionalAuthorityStatementText: '<pre>Congress has the power to enact this legislation pursuant to Article I.</pre>',
  ...over,
});

/** A just-introduced bill: no sponsors' optional fields, no counts, no latest action. */
export const billDetailSparse = (over: Partial<BillDetail> = {}): BillDetail => ({
  congress: 119,
  type: 'S',
  number: '2',
  title: 'A bill with little data',
  introducedDate: '2025-01-03',
  updateDate: '2025-01-04',
  ...over,
});

export const billEnvelope = (bill: BillDetail = billDetail()): GetBillApiResponse => ({
  bill,
  request: { billNumber: bill.number ?? '1', billType: (bill.type ?? 'HR').toLowerCase(), congress: String(bill.congress ?? 119), contentType: 'application/json', format: 'json' },
});

export const billAction = (over: Partial<BillAction> = {}): BillAction => ({
  actionDate: '2025-01-03',
  actionTime: '10:00:00',
  text: 'Introduced in House',
  type: 'IntroReferral',
  actionCode: 'Intro-H',
  sourceSystem: { name: 'House floor actions', code: 2 },
  ...over,
});

/** Actions with a committee, a recorded vote and a calendar number. */
export const billActionFull = (over: Partial<BillAction> = {}): BillAction =>
  billAction({
    actionDate: '2025-07-03',
    text: 'On passage Passed by the Yeas and Nays: 218 - 214 (Roll no. 190).',
    type: 'Floor',
    actionCode: '8000',
    committees: [{ name: 'Ways and Means Committee', systemCode: 'hswm00', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }],
    recordedVotes: [{ chamber: 'House', congress: 119, date: '2025-07-03T12:00:00Z', rollNumber: 190, sessionNumber: 1, url: 'https://clerk.house.gov/evs/2025/roll190.xml' }],
    calendarNumber: { calendar: 'House Calendar', number: '12' },
    ...over,
  });

export const billActions = (actions: BillAction[] = [billActionFull(), billAction()]): BillAction[] => actions;

export const actionsEnvelope = (
  actions: BillAction[] = billActions(),
  over: Partial<GetBillActionsApiResponse> = {},
): GetBillActionsApiResponse => ({
  actions,
  pagination: { count: actions.length },
  request: { billNumber: '1', billType: 'hr', billUrl: 'https://api.congress.gov/v3/bill/119/hr/1?format=json', congress: '119', contentType: 'application/json', format: 'json' },
  ...over,
});
