import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteDetail, houseVoteEnvelope, houseVoteListItem, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import type { CollectionKey } from '@congress/core/browse/keys';
import { currentCongress } from '@congress/core/format';
import { CollectionScreen, HubScreen } from './BrowseScreens';
import { ItemList, RowView, rowLabel, SubList } from './rows';
import { ActionsPanel, MemberCards, TextPanel } from './parts';

const C = currentCongress();

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

type Case = { key: CollectionKey; sub?: string; list: [string, string?]; array: string; item: Record<string, unknown>; detail?: { path: string; body: unknown } };
const now = () => new Date().toISOString();
const CASES: Case[] = [
  { key: 'amendments', sub: 'hamdt', list: [`/amendment/${C}`, `/amendment/${C}/hamdt`], array: 'amendments', item: { congress: C, type: 'HAMDT', number: '12' }, detail: { path: `/amendment/${C}/hamdt/12`, body: { amendment: { purpose: 'p' } } } },
  { key: 'summaries', sub: 'hr', list: [`/summaries/${C}`, `/summaries/${C}/hr`], array: 'summaries', item: { bill: { congress: C, type: 'HR', number: '1', title: 'T' }, actionDesc: 'Passed', text: '<p>x</p>' } },
  { key: 'house-votes', sub: '1', list: [`/house-vote/${C}`, `/house-vote/${C}/1`], array: 'houseRollCallVotes', item: { congress: C, sessionNumber: 1, rollCallNumber: 190 }, detail: { path: `/house-vote/${C}/1/190`, body: houseVoteEnvelope() } },
  { key: 'nominations', list: [`/nomination/${C}`], array: 'nominations', item: { congress: C, number: 1272, partNumber: '5', description: 'Jane Roe', latestAction: { actionDate: '2025-02-10', text: 'Confirmed by the Senate.' }, organization: 'Judiciary' } },
  { key: 'treaties', list: [`/treaty/${C}`], array: 'treaties', item: { congressReceived: C, number: 5 }, detail: { path: `/treaty/${C}/5`, body: { treaty: [{ topic: 'Trade', countriesParties: [{ name: 'France' }] }] } } },
  { key: 'committees', sub: 'house', list: [`/committee/${C}`, `/committee/${C}/house`], array: 'committees', item: { systemCode: 'hswm00', chamber: 'House', name: 'Ways and Means' } },
  { key: 'reports', sub: 'hrpt', list: [`/committee-report/${C}`, `/committee-report/${C}/hrpt`], array: 'reports', item: { congress: C, type: 'HRPT', number: 106, part: 1 }, detail: { path: `/committee-report/${C}/hrpt/106`, body: { committeeReports: [{ title: 'R' }] } } },
  { key: 'prints', sub: 'house', list: [`/committee-print/${C}`, `/committee-print/${C}/house`], array: 'committeePrints', item: { congress: C, chamber: 'House', jacketNumber: 48144 }, detail: { path: `/committee-print/${C}/house/48144`, body: { committeePrint: [{ title: 'P' }] } } },
  { key: 'meetings', sub: 'senate', list: [`/committee-meeting/${C}`, `/committee-meeting/${C}/senate`], array: 'committeeMeetings', item: { congress: C, chamber: 'Senate', eventId: '123' }, detail: { path: `/committee-meeting/${C}/senate/123`, body: { committeeMeeting: { eventId: '123', congress: C, chamber: 'Senate', title: 'M', date: now(), meetingStatus: 'Scheduled', committees: [{ name: 'Judiciary' }] } } } },
  { key: 'hearings', sub: 'house', list: [`/hearing/${C}`, `/hearing/${C}/house`], array: 'hearings', item: { congress: C, chamber: 'House', jacketNumber: 50 }, detail: { path: `/hearing/${C}/house/50`, body: { hearing: { title: 'H' } } } },
  { key: 'house-communications', sub: 'ec', list: [`/house-communication/${C}`, `/house-communication/${C}/ec`], array: 'houseCommunications', item: { congress: C, number: 7, communicationType: { code: 'EC' } }, detail: { path: `/house-communication/${C}/ec/7`, body: { houseCommunication: { abstract: 'a' } } } },
  { key: 'senate-communications', sub: 'pm', list: [`/senate-communication/${C}`, `/senate-communication/${C}/pm`], array: 'senateCommunications', item: { congress: C, number: 7, communicationType: { code: 'PM' } }, detail: { path: `/senate-communication/${C}/pm/7`, body: { senateCommunication: { abstract: 'a' } } } },
  { key: 'requirements', list: ['/house-requirement'], array: 'houseRequirements', item: { number: 8070 }, detail: { path: '/house-requirement/8070', body: { houseRequirement: { nature: 'n' } } } },
  { key: 'daily-record', list: ['/daily-congressional-record'], array: 'dailyCongressionalRecord', item: { volumeNumber: 170, issueNumber: 1 }, detail: { path: '/daily-congressional-record/170/1', body: { issue: { issueDate: '2024-01-03', volumeNumber: 170, issueNumber: 1, fullIssue: { sections: [{ name: 'Senate', startPage: 'S1', endPage: 'S4' }] } } } } },
  { key: 'bound-record', sub: '2024', list: ['/bound-congressional-record', '/bound-congressional-record/2024'], array: 'boundCongressionalRecord', item: { date: '2024-01-03', volumeNumber: 170 } },
  { key: 'crs', list: ['/crsreport'], array: 'CRSReports', item: { id: 'R1', title: 'A CRS report' } },
  { key: 'congresses', list: ['/congress'], array: 'congresses', item: { name: '119th Congress' } },
];

const routesFor = (c: Case, count = 120): StubRoutes => {
  const body = { [c.array]: [c.item, { ...c.item, number: 99 }], pagination: { count } };
  const r: StubRoutes = { [`/api/cg${c.list[0]}`]: { body } };
  if (c.list[1]) r[`/api/cg${c.list[1]}`] = { body };
  if (c.detail) r[`/api/cg${c.detail.path}`] = { body: c.detail.body };
  return {
    ...r,
    [`/api/votes/senate/${C}/1`]: { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN12-3', question: 'On the Nomination', result: 'Confirmed' })] }) },
    [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [] }) },
  };
};

describe('HubScreen', () => {
  test('lists every section and opens a collection', async () => {
    const { navigator } = await renderWithStore(<HubScreen />);
    expect(screen.getByText('All collections')).toBeTruthy();
    await fireEvent.press(screen.getAllByTestId(/^collection-/)[0]);
    expect(navigator.push).toHaveBeenCalled();
    await pressInAll(screen, fireEvent as never);
    wide();
    await renderWithStore(<HubScreen />);
  });
});

describe.each(CASES)('CollectionScreen: $key', (c) => {
  test('phone: rows, filters and paging', async () => {
    stub = stubFetch(routesFor(c));
    await renderWithStore(<CollectionScreen colKey={c.key} params={c.sub ? { sub: c.sub, offset: '50' } : {}} />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    await sweep();
  });

  test('tablet: the filter rail', async () => {
    wide();
    stub = stubFetch(routesFor(c, 1));
    await renderWithStore(<CollectionScreen colKey={c.key} params={c.sub ? { sub: c.sub } : {}} />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    await sweep();
  });
});

describe('CollectionScreen states', () => {
  const amendments = CASES[0];
  test('loading, error, empty and filtered-out', async () => {
    stub = stubFetch({ ...routesFor(amendments), [`/api/cg/amendment/${C}`]: { delay: 30, body: { amendments: [amendments.item], pagination: { count: 1 } } } });
    const release = stub.hold();
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    expect(screen.getByText('Loading amendments…')).toBeTruthy();
    release();
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(screen.getByText(/^Filters/));
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'zzzz');
    await screen.findByText('Nothing on this page matches.');
    await sweep();
    stub.restore();
    stub = stubFetch({ [`/api/cg/amendment/${C}`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    await waitFor(() => expect(screen.queryByText('Loading amendments…')).toBeNull());
    stub.restore();
    stub = stubFetch({ [`/api/cg/amendment/${C}`]: { body: { amendments: [], pagination: { count: 0 } } } });
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    await waitFor(() => expect(screen.queryByText('Loading amendments…')).toBeNull());
  });

  test('an older Congress than the collection has is clamped', async () => {
    stub = stubFetch({ 're:^/api/cg/house-vote/': { body: houseVotesEnvelope([houseVoteListItem()]) } });
    await renderWithStore(<CollectionScreen colKey="house-votes" params={{ congress: '110' }} />);
    expect(await screen.findByText(/from the 115th Congress on/)).toBeTruthy();
  });
});

describe('collection charts', () => {
  test('house votes: map every vote', async () => {
    wide();
    const items = [houseVoteListItem({ rollCallNumber: 1 }), houseVoteListItem({ rollCallNumber: 2 })];
    stub = stubFetch({
      [`/api/cg/house-vote/${C}`]: { body: houseVotesEnvelope(items, { pagination: { count: 200 } }) },
      're:^/api/cg/house-vote/\\d+/\\d/\\d+$': { body: houseVoteEnvelope(houseVoteDetail()) },
    });
    await renderWithStore(<CollectionScreen colKey="house-votes" params={{}} />);
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(await screen.findByText(/Map every vote|Map all|Map the/i).catch(() => screen.getAllByRole('button')[0]));
    await waitFor(() => expect(screen.getByTestId('chart:PartyMap')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('chart:PartyMap'));
  });

  test('nominations: pipeline, split and margins; phone toggles', async () => {
    const nom = (n: number, over: object = {}) => ({ congress: C, number: n, organization: 'Judiciary', receivedDate: '2025-01-10', latestAction: { actionDate: '2025-02-10', text: 'Confirmed by the Senate.' }, nominationType: { isMilitary: false }, ...over });
    stub = stubFetch({
      [`/api/cg/nomination/${C}`]: { body: { nominations: [nom(1), nom(2, { latestAction: { actionDate: '2025-03-01', text: 'Received in the Senate and referred.' } }), nom(3, { nominationType: { isMilitary: true } })], pagination: { count: 3 } } },
      [`/api/votes/senate/${C}/1`]: { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN12-3', question: 'On the Nomination', result: 'Confirmed', yeas: 52, nays: 46 }), senateVoteListItem({ roll: 3, issue: 'PN5', question: 'On the Cloture Motion', result: 'Cloture Motion Agreed to' })] }) },
      [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [] }) },
    });
    await renderWithStore(<CollectionScreen colKey="nominations" params={{}} />);
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(screen.getByText('Show charts'));
    await screen.findByLabelText('Nominations by stage', {}, { timeout: 3000 });
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    for (const b of screen.queryAllByLabelText(/: \d/)) await fireEvent.press(b);
    for (const b of screen.queryAllByRole('button').filter((x) => x.props.accessibilityState?.selected !== undefined)) await fireEvent.press(b);
    await sweep();
    await fireEvent.press(screen.getByText('Hide charts'));
    wide();
    await renderWithStore(<CollectionScreen colKey="nominations" params={{}} />, { config: { demoKey: true } });
    await screen.findAllByTestId('collection-row');
    stub.restore();
    stub = stubFetch({ [`/api/cg/nomination/${C}`]: { body: { nominations: [nom(1)], pagination: { count: 1 } } }, [`/api/votes/senate/${C}/1`]: { status: 500, body: { error: 'x' } }, [`/api/votes/senate/${C}/2`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<CollectionScreen colKey="nominations" params={{}} />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    stub.restore();
    stub = stubFetch({ [`/api/cg/nomination/${C}`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<CollectionScreen colKey="nominations" params={{}} />);
  });

  test('meetings: calendar, upcoming, fill in and a picked day', async () => {
    wide();
    const meeting = CASES.find((x) => x.key === 'meetings')!;
    const later = { ...(meeting.detail!.body as { committeeMeeting: object }).committeeMeeting, eventId: '124', date: new Date(Date.now() + 86400e3 * 3).toISOString() };
    stub = stubFetch({
      ...routesFor(meeting),
      [`/api/cg/committee-meeting/${C}`]: { body: { committeeMeetings: [meeting.item, { ...meeting.item, eventId: '124' }, { ...meeting.item, eventId: '125' }], pagination: { count: 3 } } },
      [`/api/cg/committee-meeting/${C}/senate/124`]: { body: { committeeMeeting: later } },
      [`/api/cg/committee-meeting/${C}/senate/125`]: { status: 500, body: { error: 'x' } },
    });
    await renderWithStore(<CollectionScreen colKey="meetings" params={{}} />);
    await screen.findAllByTestId('collection-row');
    await waitFor(() => expect(screen.getByTestId('chart:CalendarHeatmap')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('chart:CalendarHeatmap'));
    await sweep();
    await renderWithStore(<CollectionScreen colKey="meetings" params={{}} />, { config: { demoKey: true } });
    await screen.findAllByTestId('collection-row');
  });

  test('daily record: issue bars', async () => {
    wide();
    const daily = CASES.find((x) => x.key === 'daily-record')!;
    stub = stubFetch(routesFor(daily));
    await renderWithStore(<CollectionScreen colKey="daily-record" params={{}} />);
    await waitFor(() => expect(screen.getByTestId('chart:RecordChart')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('chart:RecordChart'));
  });
});

describe('rows and parts', () => {
  test('rowLabel and RowView states', async () => {
    expect(rowLabel({ num: 'H.R. 1', title: 'T', meta: [['a ', { bold: 'b' }], ['c']], side: [{ label: 'Passed', tone: 'law' }] } as never)).toBe('H.R. 1, Passed. T. a b\nc');
    expect(rowLabel({ meta: 'm' } as never)).toBe('Untitled. m');
    await renderWithStore(
      <>
        <RowView r={{ num: 'N', title: '' } as never} pending />
        <RowView r={{ num: 'N', title: 'T', href: '/x', meta: 'text meta', side: [{ label: 'Tag', tone: 'neutral' }] } as never} first />
        <RowView r={{ title: '', fallback: 'FB', meta: [['a', { bold: 'b' }]] } as never} />
      </>,
    );
    await sweep();
  });

  test('ItemList and SubList', async () => {
    stub = stubFetch({});
    const cfg = { row: (x: { n: number }) => ({ num: String(x.n), title: `Item ${x.n}` }), keyOf: (x: { n: number }) => String(x.n) } as never;
    await renderWithStore(<ItemList items={[]} cfg={cfg} details={new Map()} empty="Nothing found." banner={null} />);
    expect(screen.getByText('Nothing found.')).toBeTruthy();
    await renderWithStore(<ItemList items={[{ n: 1 }]} cfg={cfg} details={new Map()} />);
    expect(screen.getByText('Item 1')).toBeTruthy();
    await renderWithStore(<SubList cfg={cfg} offset={0} hrefFor={(o) => `/x?o=${o}`} deps={[1]} empty="E" fetchPage={async () => ({ items: [{ n: 2 }], total: 120 })} />);
    expect(await screen.findByText('Item 2')).toBeTruthy();
    await renderWithStore(<SubList cfg={cfg} oldestFirst offset={0} hrefFor={(o) => `/x?o=${o}`} deps={[2]} empty="E" fetchPage={async () => ({ items: [{ n: 3 }], total: 120 })} />);
    expect(await screen.findByText('Item 3')).toBeTruthy();
    await renderWithStore(<SubList cfg={cfg} offset={0} hrefFor={(o) => `/x?o=${o}`} deps={[3]} empty="E" fetchPage={async () => Promise.reject(new Error('bad'))} />);
    await waitFor(() => expect(screen.queryByText('Item 3')).toBeNull());
  });

  test('ActionsPanel, MemberCards and TextPanel', async () => {
    await renderWithStore(
      <>
        <ActionsPanel congress={119} state={{ loading: false, data: [{ actionDate: '2025-01-02', actionTime: '10:30:00', text: 'Passed H.R. 1', type: 'Floor', committee: { name: 'Judiciary' }, sourceSystem: { name: 'Senate' } }, { actionDate: '2025-01-01' }] }} />
        <ActionsPanel congress={119} title="Other" state={{ loading: false, data: [] }} />
        <ActionsPanel congress={119} title="Failed" state={{ loading: false, error: 'x' }} />
        <ActionsPanel congress={119} title="Loading" state={{ loading: true }} />
        <MemberCards list={[{ bioguideId: 'A', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', district: 1, sponsorshipDate: '2025-01-01' }, { bioguideId: 'B', firstName: 'B', lastName: 'C', party: 'R', sponsorshipWithdrawnDate: '2025-02-01' }]} />
        <MemberCards />
        <TextPanel list={[{ label: 'PDF', url: 'https://www.congress.gov/x.pdf' }] as never} />
        <TextPanel list={[]} />
        <TextPanel list={[]} loading />
      </>,
    );
    await sweep();
  });
});
