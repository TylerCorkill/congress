import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, FlatList } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import type { CollectionKey } from '@congress/core/browse/keys';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { currentCongress } from '@congress/core/format';
import { COLLECTIONS } from '@congress/core/browse/collections';
import { committeeColumns, meetingDays } from '@congress/core/browse/groups';
import { listRows } from '@congress/core/browse/rows';
import { CollectionScreen } from './BrowseScreens';
import type { LayoutItem } from './layouts';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

const C = currentCongress();
const start = Dimensions.get('window');
let stub: FetchStub;
afterEach(async () => {
  await act(() => Dimensions.set({ window: start }));
  stub?.restore();
  jest.restoreAllMocks();
});
const sized = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));

/** The words of a node, in reading order. */
const words = (n: unknown): string => (typeof n === 'string' ? n : (((n as { children?: unknown[] }).children ?? []) as unknown[]).map(words).join(''));
// A tablet draws the meetings calendar above the list, with a heading of its own.
const headings = () => screen.queryAllByRole('header').map(words).filter((h) => h !== 'Committee calendar');
/** The words of the list item a record's title is in. */
const itemWords = (title: string) => {
  let n = screen.getByText(title) as unknown as { props: { role?: string }; parent: unknown };
  while (n.props.role !== 'listitem') n = n.parent as typeof n;
  return words(n);
};
const titles = () => screen.queryAllByTestId('collection-row').map(words);
const list = () => screen.getByTestId('collection-list');
const items = () => list().props.data as LayoutItem[];
const filter = (text: string, label = 'Filter this page') => fireEvent.changeText(screen.getByLabelText(label), text);
const open = (key: CollectionKey, opts?: Parameters<typeof renderWithStore>[1]) => renderWithStore(<CollectionScreen colKey={key} params={{}} />, opts);

const committee = (systemCode: string, name: string, chamber: string, committeeTypeCode = 'Standing', parent?: string) => ({
  systemCode,
  name,
  chamber,
  committeeTypeCode,
  ...(parent ? { parent: { systemCode: parent, name: 'Agriculture Committee' } } : {}),
});
const COMMITTEES = [
  committee('ssju', 'Judiciary Committee', 'Senate'),
  committee('hsag15', 'Forestry Subcommittee', 'House', 'Subcommittee', 'hsag'),
  committee('hsba', 'Financial Services Committee', 'House'),
  committee('hsag', 'Agriculture Committee', 'House'),
  committee('hlig', 'Intelligence Committee', 'House', 'Select'),
  committee('jsec', 'Economic Committee', 'Joint', 'Joint'),
  committee('hsxx09', 'Lost Subcommittee', 'House', 'Subcommittee', 'gone'),
];
const committees = (list: unknown[] = COMMITTEES) =>
  stubFetch({
    [`/api/cg/committee/${C}`]: ({ query }: { query: URLSearchParams }) => {
      const offset = Number(query.get('offset'));
      return { body: { committees: list.slice(offset, offset + 250), pagination: { count: list.length } } };
    },
  });
/** The titles the web draws, in its order. */
const webOrder = () =>
  committeeColumns(listRows(COMMITTEES, COLLECTIONS.committees!, new Map(), false)).flatMap((c) => c.entries.flatMap((e) => [e.row, ...e.subcommittees].map((r) => r.r.title)));

describe('committees', () => {
  test.each([
    [320, 1, 1],
    [390, 1, 1],
    [390, 2, 1],
    [820, 1, 2],
    [820, Math.fround(1.3), 1],
    [820, 2, 1],
  ])('at %d and text size %d: %d across, the web’s groups and order', async (width, fontScale, across) => {
    await sized(width, fontScale);
    stub = committees();
    await open('committees');
    await screen.findByText('Agriculture');
    expect(headings()).toEqual(['Committees', 'House', 'Senate', 'Joint']);
    expect(titles()).toEqual(webOrder());
    // The House's four (two committees to a row on a tablet, a subcommittee with its parent).
    const house = items().slice(1, items().findIndex((i) => i.key === 'h:Senate'));
    expect(house.map((i) => i.ids)).toEqual(across === 1 ? [['hsag', 'hsag15'], ['hsba'], ['hlig'], ['hsxx09']] : [['hsag', 'hsag15', 'hsba'], ['hlig', 'hsxx09']]);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
  });

  test('a title is a link of its own, at least 44 points tall; a filter leaves no empty heading', async () => {
    stub = committees();
    const { navigator } = await open('committees');
    await screen.findByText('Agriculture');
    for (const t of screen.getAllByTestId('collection-row')) expect(t).toHaveStyle({ minHeight: 44 });
    await fireEvent.press(screen.getByRole('link', { name: 'Agriculture' }));
    expect(navigator.push).toHaveBeenCalledWith('/committee/house/hsag');
    // Only the orphan says whose it is.
    expect(screen.getAllByText('Subcommittee of Agriculture')).toHaveLength(1);
    await filter('forestry');
    expect(headings()).toEqual(['Committees', 'House']);
    expect(screen.getByText('Subcommittee of Agriculture')).toBeTruthy();
    await filter('zzz');
    expect(headings()).toEqual(['Committees']);
  });

  test('a list of 251 has every row and heading, and scrolling reaches the last', async () => {
    await sized(390);
    const many = Array.from({ length: 251 }, (_, i) => committee(`h${i}`, `Number ${String(i).padStart(3, '0')} Committee`, 'House'));
    stub = committees(many);
    await open('committees');
    await screen.findByText('Number 000');
    expect(items().map((i) => i.key)).toEqual(['h:House', ...many.map((c) => c.systemCode)]);
    // Virtualized: the far end isn't drawn until it is scrolled to.
    expect(screen.queryByText('Number 250')).toBeNull();
    await fireEvent(list(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 900 } } });
    for (let y = 0; y < 40 && !screen.queryByText('Number 250'); y++) {
      await fireEvent(list(), 'contentSizeChange', 390, 20000);
      await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y: 19100 }, contentSize: { width: 390, height: 20000 }, layoutMeasurement: { width: 390, height: 900 } } });
      await act(() => new Promise((done) => setTimeout(done, 60)));
    }
    expect(screen.getByText('Number 250')).toBeTruthy();
  });

  test('a rotation keeps the committee on screen, though the items are dealt out again', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await sized(390);
    stub = committees();
    await open('committees');
    await screen.findByText('Agriculture');
    const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
    await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y: 900 }, contentSize: { width: 390, height: 4000 }, layoutMeasurement: { width: 390, height: 900 } } });
    const at = items().findIndex((i) => i.key === 'hlig');
    await fireEvent(list(), 'viewableItemsChanged', { viewableItems: [{ index: at, key: 'hlig', isViewable: true, item: {} }], changed: [] });
    await wait(300);
    await sized(820);
    await wait(200);
    expect(toIndex).toHaveBeenLastCalledWith({ index: items().findIndex((i) => i.ids.includes('hlig')), animated: false });
    expect(items().findIndex((i) => i.ids.includes('hlig'))).not.toBe(at);
  });
});

const MEETINGS = { '1': '2025-12-24T01:00:00Z', '2': undefined, '3': '2025-12-23T14:00:00Z', '4': '2025-12-17T16:00:00Z' };
const LIST = Object.keys(MEETINGS).map((eventId) => ({ congress: C, chamber: 'House', eventId }));
const RECORDS = Object.fromEntries(
  Object.entries(MEETINGS).map(([id, date]) => [id, { committeeMeeting: { title: `Meeting ${id}`, date, type: 'Hearing', committees: [{ name: 'House Ethics Committee' }] } }]),
);
const meetings = () =>
  stubFetch({
    [`/api/cg/committee-meeting/${C}`]: { body: { committeeMeetings: LIST, pagination: { count: 40 } } },
    ...Object.fromEntries(Object.entries(RECORDS).map(([id, body]) => [`/api/cg/committee-meeting/${C}/house/${id}`, { body }])),
  });

describe('meetings', () => {
  test.each([320, 390, 820].flatMap((w) => [1, Math.fround(1.3), 2].map((s) => [w, s] as const)))(
    'at %d and text size %d: a heading for each day, the web’s order',
    async (width, fontScale) => {
      await sized(width, fontScale);
      stub = meetings();
      await open('meetings');
      await screen.findByText('Meeting 3');
      const web = meetingDays(listRows(LIST, COLLECTIONS.meetings!, new Map(Object.entries(RECORDS)), false), Date.now());
      expect(headings()).toEqual(['Committee meetings', ...web.map((d) => d.heading)]);
      expect(titles()).toEqual(web.flatMap((d) => d.rows.map((r) => r.r.title)));
      // Time first, above the title; then the committee and what kind it is.
      expect(itemWords('Meeting 3')).toBe('9:00\u00a0a.m.Meeting 3House EthicsHearing');
    },
  );

  test('loading rows until the records are in; then filtering hides the days with nothing', async () => {
    stub = meetings();
    const release = stub.hold(`/api/cg/committee-meeting/${C}/house/4`);
    await open('meetings');
    await screen.findByText('Showing 4 of 40 meetings');
    expect(screen.getByText('Loading committee meetings')).toBeTruthy();
    expect(titles()).toEqual([]);
    release();
    await screen.findByText('Meeting 4');
    await filter('meeting 4');
    expect(headings()).toEqual(['Committee meetings', 'Wednesday, Dec 17, 2025']);
  });

  test('the demo key has no days: a plain list', async () => {
    stub = meetings();
    await open('meetings', { config: { demoKey: true } });
    await screen.findByText('Event 1');
    expect(headings()).toEqual(['Committee meetings']);
    expect(screen.getByTestId('demo-banner')).toBeTruthy();
    expect(stub.calls).toHaveLength(1);
  });
});

describe('bill summaries and Congresses', () => {
  const summaries = [1, 2, 3].map((n) => ({ bill: { congress: C, type: 'HR', number: String(n), title: `Bill ${n}` }, text: '<p>Does a thing.</p>', actionDesc: 'Introduced in House', actionDate: '2025-01-03' }));
  const congresses = [0, 1, 2, 3].map((i) => ({ name: `${C - i}th Congress`, startYear: String(2025 - 2 * i), endYear: String(2026 - 2 * i), url: `https://api.congress.gov/v3/congress/${C - i}`, sessions: [{ number: 1, type: 'R' }] }));

  test.each([
    [320, 1, 1, 1],
    [390, 1, 1, 1],
    [820, 1, 2, 3],
    [820, 2, 1, 1],
  ])('at %d and text size %d: %d summaries and %d Congresses across', async (width, fontScale, two, three) => {
    await sized(width, fontScale);
    stub = stubFetch({ [`/api/cg/summaries/${C}`]: { body: { summaries, pagination: { count: 3 } } }, '/api/cg/congress': { body: { congresses, pagination: { count: 4 } } } });
    const first = await open('summaries');
    await screen.findByText('Bill 1');
    expect(items().map((i) => i.ids.length)).toEqual(two === 1 ? [1, 1, 1] : [2, 1]);
    expect(titles()).toEqual(['Bill 1', 'Bill 2', 'Bill 3']);
    expect(itemWords('Bill 1')).toBe('Bill 1Does a thing.H.R. 1, Jan 3, 2025Introduced in House');
    await first.unmount();
    await open('congresses');
    await screen.findByText(`${C}th Congress`);
    expect(items().map((i) => i.ids.length)).toEqual(three === 1 ? [1, 1, 1, 1] : [3, 1]);
    expect(itemWords(`${C}th Congress`)).toBe(`${C}th Congress2025 to 2026One regular sessionCurrent`);
    await filter('2023', 'Number or year');
    expect(titles()).toEqual([`${C - 1}th Congress`]);
  });

  test('parts a record lacks are left out', async () => {
    const bare = { bill: { congress: C, type: 'HR', number: '9', title: 'Bare' } };
    stub = stubFetch({ [`/api/cg/summaries/${C}`]: { body: { summaries: [bare], pagination: { count: 1 } } }, '/api/cg/congress': { body: { congresses: [{ name: 'Some Congress', startYear: '1', endYear: '2' }], pagination: { count: 1 } } } });
    const first = await open('summaries');
    await screen.findByText('Bare');
    expect(itemWords('Bare')).toBe('BareH.R. 9');
    await first.unmount();
    await open('congresses');
    await screen.findByText('Some Congress');
    expect(itemWords('Some Congress')).toBe('Some Congress1 to 2');
  });

  test('a failure says so, and can be tried again', async () => {
    let fail = true;
    stub = stubFetch({ [`/api/cg/summaries/${C}`]: () => (fail ? { status: 500, body: { error: 'Upstream is down' } } : { body: { summaries, pagination: { count: 3 } } }) });
    await open('summaries');
    expect(await screen.findByText('Upstream is down')).toBeTruthy();
    expect(titles()).toEqual([]);
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(titles()).toHaveLength(3));
  });
});
