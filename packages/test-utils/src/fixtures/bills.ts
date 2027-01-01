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

// The real week of December 7, 2026, from govinfo's bill status files, as it stood on December 12
// before H.R. 1520 was signed that day.

/** The seven laws of the week, Public Laws 119-156 to 119-162. */
export const decemberWeekLaws: BillListItem[] = [
  billListItem({
    type: 'HR',
    number: '973',
    title: 'Setting Consumer Standards for Lithium-Ion Batteries Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-02-04',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-156.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/973?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '1155',
    title: 'Recovery of Stolen Checks Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-02-10',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-157.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/1155?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '1190',
    title: 'Expanding Access to Capital for Rural Job Creators Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-02-11',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-158.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/1190?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '2478',
    title: 'Financial Exploitation Prevention Act of 2025',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-03-27',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-159.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/2478?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '5235',
    title: 'Skills-Based Federal Contracting Act of 2025',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-09-09',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-160.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/5235?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '9496',
    title: 'End Tax Penalties on American Hostages Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2026-06-29',
    latestAction: { actionDate: '2026-12-09', text: 'Became Public Law No: 119-161.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/9496?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '4624',
    title: 'Muhammad Ali American Boxing Revival Act of 2026',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-07-23',
    latestAction: { actionDate: '2026-12-10', text: 'Became Public Law No: 119-162.' },
    updateDate: '2026-12-10',
    updateDateIncludingText: '2026-12-10T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/4624?format=json',
  }),
];

/** The bills and concurrent resolution that week's House and Senate votes passed or failed. */
export const decemberWeekVotedBills: BillListItem[] = [
  billListItem({
    type: 'S',
    number: '3897',
    title: "Officer John Barnes and Chief Michael Ansbro Public Safety Officers' Benefit Program Expansion Act of 2026",
    originChamber: 'Senate',
    originChamberCode: 'S',
    introducedDate: '2026-02-24',
    latestAction: { actionDate: '2026-12-08', text: 'Motion to reconsider laid on the table Agreed to without objection.' },
    updateDate: '2026-12-08',
    updateDateIncludingText: '2026-12-08T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/s/3897?format=json',
  }),
  billListItem({
    type: 'S',
    number: '4395',
    title: 'Terrorism Risk Insurance Program Reauthorization Act of 2026',
    originChamber: 'Senate',
    originChamberCode: 'S',
    introducedDate: '2026-04-27',
    latestAction: { actionDate: '2026-12-08', text: 'Motion to reconsider laid on the table Agreed to without objection.' },
    updateDate: '2026-12-08',
    updateDateIncludingText: '2026-12-08T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/s/4395?format=json',
  }),
  billListItem({
    type: 'S',
    number: '675',
    title: 'Theodore Roosevelt Presidential Library Act',
    originChamber: 'Senate',
    originChamberCode: 'S',
    introducedDate: '2025-02-20',
    latestAction: { actionDate: '2026-12-09', text: 'Motion to reconsider laid on the table Agreed to without objection.' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/s/675?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '11236',
    title: 'Banning Congressional, Presidential and Judicial Stock Trading Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2026-12-04',
    latestAction: { actionDate: '2026-12-09', text: 'On motion to suspend the rules and pass the bill Failed by the Yeas and Nays: (2/3 required): 242 - 177, 1 Present (Roll no. 345).' },
    updateDate: '2026-12-09',
    updateDateIncludingText: '2026-12-09T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/11236?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '11235',
    title: 'Stop Insider Trading Act',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2026-12-04',
    latestAction: { actionDate: '2026-12-10', text: 'Received in the Senate.' },
    updateDate: '2026-12-10',
    updateDateIncludingText: '2026-12-10T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/11235?format=json',
  }),
  billListItem({
    type: 'HCONRES',
    number: '126',
    title: 'Directing the President, pursuant to section 5(c) of the War Powers Resolution, to remove United States Armed Forces from hostilities with Iran.',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2026-11-10',
    latestAction: { actionDate: '2026-12-11', text: 'Received in the Senate and referred to the Committee on Foreign Relations.' },
    updateDate: '2026-12-11',
    updateDateIncludingText: '2026-12-11T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hconres/126?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '11270',
    title: 'Farm, Food, and National Security Act of 2026',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2026-12-09',
    latestAction: { actionDate: '2026-12-11', text: 'Cloture motion on the motion to proceed to the measure presented in Senate. (CR S6394)' },
    updateDate: '2026-12-11',
    updateDateIncludingText: '2026-12-11T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/11270?format=json',
  }),
  billListItem({
    type: 'HR',
    number: '1520',
    title: 'Further Continuing Appropriations, Legislative Branch, Military Construction and Veterans Affairs, and Extensions Act, 2027',
    originChamber: 'House',
    originChamberCode: 'H',
    introducedDate: '2025-02-24',
    latestAction: { actionDate: '2026-12-11', text: 'Presented to President.' },
    updateDate: '2026-12-11',
    updateDateIncludingText: '2026-12-11T12:00:00Z',
    url: 'https://api.congress.gov/v3/bill/119/hr/1520?format=json',
  }),
];
