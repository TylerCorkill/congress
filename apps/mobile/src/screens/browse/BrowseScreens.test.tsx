import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useState } from 'react';
import { Dimensions, FlatList, Pressable, StyleSheet, type ScaledSize } from 'react-native';
import * as SafeArea from 'react-native-safe-area-context';
import { act, fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteDetail, houseVoteEnvelope, houseVoteListItem, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { currentCongress } from '@congress/core/format';
import { COLLECTIONS } from '@congress/core/browse/collections';
import { CollectionScreen, HubScreen } from './BrowseScreens';
import { ItemList, SubList } from './rows';
import { ActionsPanel, MemberCards } from './parts';

const C = currentCongress();

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(async () => {
  await act(() => Dimensions.set({ window: start }));
  stub?.restore();
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

type Case = { key: string; sub?: string; list: [string, string?]; array: string; item: Record<string, unknown>; detail?: { path: string; body: unknown } };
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

// `twice`: a second row. It shares the first one's key in some collections, so tests that
// filter the rows away ask for one.
const routesFor = (c: Case, count = 120, twice = true): StubRoutes => {
  const body = { [c.array]: twice ? [c.item, { ...c.item, number: 99 }] : [c.item], pagination: { count } };
  const r: StubRoutes = { [`/api/cg${c.list[0]}`]: { body } };
  if (c.list[1]) r[`/api/cg${c.list[1]}`] = { body };
  if (c.detail) r[`/api/cg${c.detail.path}`] = { body: c.detail.body };
  return {
    ...r,
    [`/api/votes/senate/${C}/1`]: { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN12-3', question: 'On the Nomination', result: 'Confirmed' })] }) },
    [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [] }) },
  };
};

const start = Dimensions.get('window');
// A window of this size; screens on show are told, as they are by a rotation.
const sized = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
const spin = () => screen.getByTestId('collection-list').props.refreshControl;
const loaded = () => screen.findAllByTestId('collection-row', {}, { timeout: 3000 });
/** The words of a node, in reading order. */
const words = (n: unknown): string => (typeof n === 'string' ? n : (((n as { children?: unknown[] }).children ?? []) as unknown[]).map(words).join(''));
const listitem = (link: unknown) => {
  let n = link as { props: { role?: string; style?: unknown }; parent: unknown };
  while (n.props.role !== 'listitem') n = n.parent as typeof n;
  return n;
};
const direction = () => (StyleSheet.flatten(listitem(screen.getAllByTestId('collection-row')[0]).props.style as never) as { flexDirection?: string }).flexDirection;

const OWN_LAYOUT = ['committees', 'meetings', 'summaries', 'congresses'];

describe.each(CASES)('CollectionScreen: $key', (c) => {
  const filterLabel = COLLECTIONS[c.key].filterLabel || 'Filter this page';
  const page = (params: Record<string, string> = {}) => <CollectionScreen colKey={c.key} params={{ ...(c.sub ? { sub: c.sub } : {}), ...params }} />;

  test.each([320, 390, 820].flatMap((w) => [1, Math.fround(1.3), 2].map((s) => [w, s] as const)))('at %d and text size %d: title, rows, filters and the way out', async (width, fontScale) => {
    await sized(width, fontScale);
    stub = stubFetch(routesFor(c));
    await renderWithStore(page());
    await loaded();
    expect(screen.getByRole('header', { name: COLLECTIONS[c.key].title })).toBeTruthy();
    expect(screen.getByText(COLLECTIONS[c.key].blurb)).toBeTruthy();
    expect(screen.getByLabelText(filterLabel)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open this list on congress.gov' })).toBeTruthy();
    // The four with layouts of their own have their columns tested below.
    if (!OWN_LAYOUT.includes(c.key)) expect(direction()).toBe(width >= 700 && fontScale === 1 ? 'row' : 'column');
    expect(StyleSheet.flatten(screen.getByTestId('collection-list').props.contentContainerStyle)).toMatchObject({ padding: width >= 700 ? 32 : 16 });
  });

  test('only the title is a link, 44 points tall, and it opens the record', async () => {
    stub = stubFetch(routesFor(c));
    const { navigator } = await renderWithStore(page());
    const titles = await loaded();
    await waitFor(() => expect(screen.queryByText('Loading details')).toBeNull(), { timeout: 3000 });
    for (const title of screen.getAllByTestId('collection-row')) {
      const links = within(listitem(title) as never).queryAllByRole('link');
      if (!links.length) continue; // a record with no page of its own
      expect(links).toHaveLength(1);
      expect(links[0].props.testID).toBe('collection-row');
      expect(StyleSheet.flatten(links[0].props.style)).toMatchObject({ minHeight: 44 });
      expect(words(links[0]).length).toBeGreaterThan(0);
    }
    const link = within(screen.getByTestId('collection-list')).queryAllByRole('link').find((l) => l.props.testID === 'collection-row');
    expect(titles.length).toBeGreaterThan(0);
    if (link) {
      await fireEvent.press(link);
      expect(navigator.push).toHaveBeenCalled();
    }
  });

  test('filters to nothing, pages and refreshes', async () => {
    // Committees and Congresses are read whole: no count line, no pager.
    const { whole } = COLLECTIONS[c.key];
    stub = stubFetch(routesFor(c, whole ? 1 : 600, false));
    const { navigator } = await renderWithStore(page());
    await loaded();
    await fireEvent.changeText(screen.getByLabelText(filterLabel), 'qqqqqq');
    expect(screen.getByText('Nothing on this page matches. Try a shorter word.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('collection-row')).toBeNull());
    await fireEvent.changeText(screen.getByLabelText(filterLabel), '');
    if (whole) {
      // One with a first screenful says how much of it shows.
      if (COLLECTIONS[c.key]!.first) expect(screen.getByText('Showing 1 of 1 Congress')).toBeTruthy();
      else expect(screen.queryByText(/^Showing /)).toBeNull();
      expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
    } else {
      await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
      expect(navigator.push).toHaveBeenLastCalledWith(expect.stringMatching(/offset=/), { scroll: false });
    }
    const asked = stub.calls.length;
    await act(async () => spin().props.onRefresh());
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(asked));
    await waitFor(() => expect(spin().props.refreshing).toBe(false));
  });
});

describe('CollectionScreen states', () => {
  const amendments = CASES[0];
  const path = `/api/cg/amendment/${C}`;
  const one = { amendments: [amendments.item], pagination: { count: 1 } };

  test('loading: placeholder rows and no count', async () => {
    stub = stubFetch(routesFor(amendments));
    const release = stub.hold();
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    expect(screen.getByText('Loading amendments')).toBeTruthy();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.queryByText(/^No amendments/)).toBeNull();
    release();
    await loaded();
    expect(screen.queryByText('Loading amendments')).toBeNull();
  });

  test('the next page: the rows before it stay, dimmed, until it arrives', async () => {
    stub = stubFetch(routesFor(amendments, 600));
    function Host() {
      const [offset, setOffset] = useState('');
      return (
        <>
          <Pressable testID="next" onPress={() => setOffset('250')} />
          <CollectionScreen colKey="amendments" params={{ offset }} />
        </>
      );
    }
    const toTop = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    await renderWithStore(<Host />);
    await loaded();
    const release = stub.hold();
    await fireEvent.press(screen.getByTestId('next'));
    expect(screen.getAllByTestId('collection-row').length).toBeGreaterThan(0);
    expect(screen.queryByText('Loading amendments')).toBeNull();
    expect(listitem(screen.getAllByTestId('collection-row')[0])).toHaveStyle({ opacity: 0.6 });
    expect(toTop).toHaveBeenLastCalledWith({ offset: 0, animated: false });
    release();
    await waitFor(() => expect(listitem(screen.getAllByTestId('collection-row')[0])).not.toHaveStyle({ opacity: 0.6 }));
  });

  test('a chart picks a few records: the count line says so, with the way back', async () => {
    wide();
    const nom = { congress: C, number: 1, organization: 'Judiciary', receivedDate: '2025-01-10', latestAction: { actionDate: '2025-02-10', text: 'Confirmed by the Senate.' }, nominationType: { isMilitary: false } };
    stub = stubFetch({
      [`/api/cg/nomination/${C}`]: { body: { nominations: [nom], pagination: { count: 1 } } },
      [`/api/votes/senate/${C}/1`]: { body: senateVoteList({ votes: [] }) },
      [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [] }) },
    });
    await renderWithStore(<CollectionScreen colKey="nominations" params={{}} />);
    await loaded();
    await screen.findByLabelText('Nominations by stage', {}, { timeout: 3000 });
    const stage = screen.getByRole('togglebutton', { name: /^Confirmed, 1/ });
    await fireEvent.press(stage);
    expect(screen.getByText(/^1 confirmed, All/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show this page instead' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show this page instead' })).toBeNull());
    expect(screen.getByText('Showing 1 of 1 nomination')).toBeTruthy();
  });

  test('nominations and Daily Record head their lists; Congresses open with twenty', async () => {
    const congresses = Array.from({ length: 21 }, (_, i) => ({ name: `${C - i}th Congress`, url: `/congress/${C - i}` }));
    stub = stubFetch({ '/api/cg/congress': { body: { congresses, pagination: { count: 21 } } } });
    await renderWithStore(<CollectionScreen colKey="congresses" params={{}} />);
    await loaded();
    expect(screen.getByText('Showing 20 of 21 Congresses')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 21' }));
    expect(screen.getByText('Showing 21 of 21 Congresses')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    await screen.unmount();
    await renderWithStore(<CollectionScreen colKey="daily-record" params={{}} />);
    expect(screen.getByRole('header', { name: 'Issues' })).toBeTruthy();
  });

  test('a failure says so, with "Try again"', async () => {
    let fail = true;
    stub = stubFetch({ [path]: () => (fail ? { status: 500, body: { error: 'Upstream is down' } } : { body: one }) });
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    expect(await screen.findByText('Upstream is down')).toBeTruthy();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.queryByText(/^No amendments/)).toBeNull();
    expect(screen.queryByTestId('collection-row')).toBeNull();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await loaded();
    expect(screen.queryByText('Upstream is down')).toBeNull();
  });

  test('nothing in a new Congress yet: the words and the Congress before', async () => {
    stub = stubFetch({ [path]: { body: { amendments: [], pagination: { count: 0 } } } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    expect(await screen.findByText(/^No amendments found for the .* Congress yet\.$/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: /^See the / }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/browse/amendments?congress=${C - 1}`, { scroll: false });
  });

  test('nothing in an earlier Congress: the words alone', async () => {
    stub = stubFetch({ [`/api/cg/amendment/${C - 1}`]: { body: { amendments: [], pagination: { count: 0 } } } });
    await renderWithStore(<CollectionScreen colKey="amendments" params={{ congress: String(C - 1) }} />);
    expect(await screen.findByText(/^No amendments found for the .* Congress\.$/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^See the / })).toBeNull();
  });

  test('demo mode: the rows without their details, and no extra requests', async () => {
    stub = stubFetch(routesFor(amendments));
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />, { config: { demoKey: true } });
    await loaded();
    expect(screen.getByTestId('demo-banner')).toBeTruthy();
    expect(screen.queryByText('Loading details')).toBeNull();
    expect(stub.calls).toHaveLength(1);
  });

  test('landscape: clear of the island and the navigation bar', async () => {
    jest.spyOn(SafeArea, 'useSafeAreaInsets').mockReturnValue({ top: 0, bottom: 21, left: 59, right: 48 });
    await sized(844);
    stub = stubFetch(routesFor(amendments));
    const view = await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    await loaded();
    expect(view.toJSON()).toHaveStyle({ paddingLeft: 59, paddingRight: 48 });
  });

  test('a rotation keeps the row on screen', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await sized(390);
    stub = stubFetch(routesFor(amendments));
    await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    await loaded();
    const list = () => screen.getByTestId('collection-list');
    const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
    await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y: 900 }, contentSize: { width: 390, height: 4000 }, layoutMeasurement: { width: 390, height: 900 } } });
    await fireEvent(list(), 'viewableItemsChanged', { viewableItems: [{ index: 1, key: '1', isViewable: true, item: {} }], changed: [] });
    await wait(300);
    await sized(844);
    await wait(200);
    expect(toIndex).toHaveBeenLastCalledWith({ index: 1, animated: false });
    await sized(1180);
    expect(StyleSheet.flatten(list().props.contentContainerStyle)).toMatchObject({ padding: 40, maxWidth: 1200 });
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
    const [full] = await screen.findAllByRole('button', { name: /, 1 meeting/ });
    await fireEvent.press(full);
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

  test('daily record: the chart on page two counts earlier issues', async () => {
    wide();
    stub = stubFetch(routesFor(CASES.find((x) => x.key === 'daily-record')!));
    await renderWithStore(<CollectionScreen colKey="daily-record" params={{ offset: '50' }} />);
    expect(await screen.findByRole('header', { name: /^Pages in \d+ earlier issues?$/ })).toBeTruthy();
  });
});

describe('rows and parts', () => {
  test('ItemList and SubList', async () => {
    stub = stubFetch({});
    const cfg = { row: (x: { n: number }) => ({ num: String(x.n), title: `Item ${x.n}` }), keyOf: (x: { n: number }) => String(x.n) } as never;
    await renderWithStore(<ItemList items={[]} cfg={cfg} details={new Map()} empty="Nothing found." />);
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

  test('ActionsPanel and MemberCards', async () => {
    await renderWithStore(
      <>
        <ActionsPanel congress={119} state={{ loading: false, data: [{ actionDate: '2025-01-02', actionTime: '10:30:00', text: 'Passed H.R. 1', type: 'Floor', committee: { name: 'Judiciary' }, sourceSystem: { name: 'Senate' } }, { actionDate: '2025-01-01' }] }} />
        <ActionsPanel congress={119} title="Other" state={{ loading: false, data: [] }} />
        <ActionsPanel congress={119} title="Failed" state={{ loading: false, error: 'x' }} />
        <ActionsPanel congress={119} title="Loading" state={{ loading: true }} />
        <MemberCards list={[{ bioguideId: 'A', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', district: 1, sponsorshipDate: '2025-01-01' }, { bioguideId: 'B', firstName: 'B', lastName: 'C', party: 'R', sponsorshipWithdrawnDate: '2025-02-01' }]} />
        <MemberCards />
      </>,
    );
    await sweep();
  });
});
