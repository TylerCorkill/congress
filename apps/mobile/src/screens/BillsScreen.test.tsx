import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, FlatList, Platform, StyleSheet, type ScaledSize } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { pressInAll, scrollAndRefresh } from '@congress/test-utils/fixtures/mobile-helpers';
import { billDetail, billDetailSparse, billEnvelope, billListItem, billListItemSparse, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { congressFirstYear, fmtDate, ordinal } from '@congress/core/format';
import { parseBillsParams } from '@congress/core/routeParams';
import { BillsScreen } from './BillsScreen';

// The fixtures' Congress; the date is held there.
const C = 119;

let stub: FetchStub;
const start = Dimensions.get('window');
// A window of this width; screens on show are told, as they are by a rotation.
const sized = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
beforeEach(() => holdDate());
afterEach(async () => {
  jest.useRealTimers();
  await act(() => Dimensions.set({ window: start }));
  stub?.restore();
  jest.restoreAllMocks();
});

const items = [
  billListItem({ number: '1', latestAction: { actionDate: '2025-01-01', text: 'Older action' } }),
  billListItem({ number: '2', title: 'Second bill', latestAction: { actionDate: '2025-06-01', text: 'Newer action' } }),
  billListItemSparse({ type: 'S', number: '3' }),
];

const routes = (count = 120) => ({
  // the list asks for a page of bills, the frame for one row
  [`/api/cg/bill/${C}`]: ({ query }: { query: URLSearchParams }) => ({ body: billsEnvelope(items, { pagination: { count: query.get('limit') === '1' ? 20654 : count } }) }),
  [`/api/cg/bill/${C}/hr`]: { body: billsEnvelope(items) },
  [`/api/cg/law/${C}`]: ({ query }: { query: URLSearchParams }) => ({ body: billsEnvelope([billListItem()], { pagination: { count: query.get('limit') === '1' ? 162 : 1 } }) }),
  [`/api/cg/bill/${C}/hr/1`]: { body: billEnvelope(billDetail({ laws: undefined, cosponsors: { count: 3, countIncludingWithdrawnCosponsors: 3, url: '' } })) },
  [`/api/cg/bill/${C}/hr/2`]: { body: billEnvelope(billDetailSparse({ sponsors: undefined })) },
  [`/api/cg/bill/${C}/s/3`]: { status: 500, body: { error: 'x' } },
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const params = (sp: Record<string, string> = {}) => parseBillsParams(sp);

const text = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  const n = node as { children?: unknown[] } | null;
  return n?.children ? n.children.map(text).join('') : '';
};
// the words of each row, in reading order
const rowsRead = () => screen.getAllByTestId('bill-row').map((link) => {
  let n = link as unknown as { props: { role?: string }; parent: unknown };
  while (n.props.role !== 'listitem') n = n.parent as typeof n;
  return text(n);
});
const phone = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 } as ScaledSize);
const openSheet = () => fireEvent.press(screen.getByTestId('filters-button'));

type Spoken = { accessibilityRole?: string; role?: string; accessibilityLabel?: string; accessibilityElementsHidden?: boolean; accessibilityState?: Record<string, unknown>; accessibilityValue?: { text?: string }; editable?: boolean; testID?: string };
// What a screen reader meets, in reading order: each element with a role, as
// "role name (states)". `within` is the testID to read under.
function spoken(within?: string) {
  const out: string[] = [];
  const words = (n: unknown): string => {
    if (typeof n === 'string') return n;
    const node = n as { children?: unknown[] } | null;
    return (node?.children ?? []).map(words).join(' ');
  };
  const walk = (n: unknown, on: boolean) => {
    if (!n || typeof n === 'string') return;
    if (Array.isArray(n)) return n.forEach((c) => walk(c, on));
    const { type, props, children } = n as { type: string; props: Spoken; children?: unknown[] };
    const inside = on || props.testID === within;
    const role = props.accessibilityRole ?? props.role ?? (type === 'TextInput' ? 'textbox' : undefined);
    if (inside && role && !props.accessibilityElementsHidden) {
      // a group is named by its label alone, not by everything in it
      const name = (props.accessibilityLabel ?? (['list', 'radiogroup', 'tablist'].includes(role) ? '' : words(n))).replace(/\s+/g, ' ').trim();
      const state = props.accessibilityState ?? {};
      const states = ['checked', 'selected', 'expanded', 'disabled'].filter((k) => state[k] !== undefined && !(k === 'disabled' && !state[k])).map((k) => `${k}=${state[k]}`);
      if (props.editable === false && !state.disabled) states.push('disabled=true');
      if (props.accessibilityValue?.text) states.push(`value=${props.accessibilityValue.text}`);
      out.push([role, name, states.length ? `(${states.join(', ')})` : ''].filter(Boolean).join(' '));
    }
    walk(children ?? [], inside);
  };
  walk(screen.toJSON(), !within);
  return out;
}

describe('BillsScreen', () => {
  test('the title, the frame, the filters, the count line and the rows', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    expect(screen.getByText('Loading bills…')).toBeTruthy();
    release();
    expect((await screen.findAllByTestId('bill-row')).length).toBe(3);
    expect(screen.getByRole('header', { name: 'Bills' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Latest on bills' })).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'This Congress so far' })).toBeTruthy();
    expect(screen.getByText('20,654')).toBeTruthy();
    expect(screen.getByText('162')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Both' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('Showing 3 of 120 bills')).toBeTruthy();
    expect(screen.getByText('Filters')).toBeTruthy();
    await pressInAll(screen, fireEvent as never);
    await fireEvent.press(screen.getByText('Open this list on congress.gov'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('what this Congress works on'));
    expect(navigator.push).toHaveBeenCalledWith(`/fingerprint/${C}`, undefined);
  });

  test('a row: only the title links, 44pt tall; number, sponsor, status and date read in order', async () => {
    phone();
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findByText(/supporters$/);
    const link = screen.getAllByTestId('bill-row')[0];
    expect(link.props.accessibilityRole).toBe('link');
    expect(text(link)).toBe(billListItem().title!);
    expect(StyleSheet.flatten(link.props.style).minHeight).toBe(44);
    await fireEvent.press(link);
    expect(navigator.push).toHaveBeenCalledWith(`/bill/${billListItem().congress}/hr/1`);
    const read = rowsRead()[0];
    const at = ['H.R. 1', billListItem().title!, '4 supporters', 'Older action', 'Jan 1'].map((w) => read.indexOf(w));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // official text, since 'Older action' is in no wording we know: two lines on a phone
    expect(screen.getByText('Older action').props.numberOfLines).toBe(2);
  });

  test('no sponsor, no action and a very long title', async () => {
    const long = 'To amend title 38, United States Code, '.repeat(12).trim();
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([billListItemSparse({ type: 'S', number: '3', title: long })]) } });
    await renderWithStore(<BillsScreen params={params()} />);
    expect(await screen.findByText(long)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading details')).toBeNull());
    expect(rowsRead()).toEqual([`S. 3${long}`]);
  });

  test('a law row says so in a sentence', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([billListItem()]) } });
    await renderWithStore(<BillsScreen params={params()} />);
    expect(await screen.findByText('It became law.')).toBeTruthy();
  });

  test('the frame is on the first page only', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ offset: '50' })} />);
    await screen.findAllByTestId('bill-row');
    expect(screen.queryByRole('header', { name: 'This Congress so far' })).toBeNull();
  });

  test('pull to refresh shows the spinner while the list reloads, then settles', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    const refreshing = () => screen.container.queryAll((i) => !!(i.props.refreshControl as unknown))[0].props.refreshControl as { props: { refreshing: boolean; onRefresh: () => void } };
    expect(refreshing().props.refreshing).toBe(false);
    const release = stub.hold(`/api/cg/bill/${C}`);
    await act(async () => {
      refreshing().props.onRefresh();
    });
    await waitFor(() => expect(refreshing().props.refreshing).toBe(true));
    release();
    await waitFor(() => expect(refreshing().props.refreshing).toBe(false));
    expect(screen.getAllByTestId('bill-row').length).toBe(3);
  });

  test('counting supporters, then the list', async () => {
    stub = stubFetch(routes());
    const release = stub.hold(`/api/cg/bill/${C}/hr/1`);
    await renderWithStore(<BillsScreen params={params({ sort: 'supporters' })} />);
    expect(await screen.findByText(/Counting supporters… 2 of 3/)).toBeTruthy();
    release();
    await screen.findAllByTestId('bill-row');
  });

  test('error, and no bills', async () => {
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { status: 500, body: { error: 'boom' } } });
    await renderWithStore(<BillsScreen params={params()} />);
    expect(await screen.findByText(/boom/)).toBeTruthy();
    stub.restore();
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { body: billsEnvelope([]) } });
    await renderWithStore(<BillsScreen params={params({ from: '2025-02-01' })} />);
    expect(await screen.findByText('No bills match these filters.')).toBeTruthy();
  });

  test('a failed list can be tried again', async () => {
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { status: 500, body: { error: 'boom' } } });
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findByText(/boom/);
    stub.set(routes());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect((await screen.findAllByTestId('bill-row')).length).toBeGreaterThan(0);
  });

  test('one bill and fifty', async () => {
    for (const n of [1, 50]) {
      stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope(Array.from({ length: n }, (_, i) => billListItem({ number: String(i + 1) })), { pagination: { count: n } }) } });
      const view = await renderWithStore(<BillsScreen params={params()} />, { config: { demoKey: true } });
      expect(await screen.findByText(n === 1 ? 'Showing 1 of 1 bill' : 'Showing 50 of 50 bills')).toBeTruthy();
      // virtualized: only the first rows are drawn at once
      expect(screen.getAllByTestId('bill-row').length).toBe(Math.min(n, 10));
      expect(screen.queryByText('Next page')).toBeNull();
      await act(async () => view.unmount());
      stub.restore();
    }
  });

  test('pages with the pager', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Next page'));
    expect(navigator.push).toHaveBeenCalledWith('/?offset=50', { scroll: false });
  });

  test('the chamber and the page filter are on the screen', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('chamber=senate'), { scroll: false });
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'second');
    expect(screen.getAllByTestId('bill-row')).toHaveLength(1);
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'zzzz');
    expect(await screen.findByText('No bills on this page match.')).toBeTruthy();
  });

  test('VoiceOver is told when the page filter changes the count line', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    say.mockClear();
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'second');
    expect(say).toHaveBeenLastCalledWith('1 match on this page');
  });

  test('the sheet: type, dates, sort, per page, clear; chips drop filters', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params({ chamber: 'house', from: '2025-01-01' })} />);
    await screen.findByText(/Updated since/);
    const last = () => jest.mocked(navigator.push).mock.calls.at(-1)![0];
    await fireEvent.press(screen.getByLabelText(`Remove filter Updated since ${fmtDate('2025-01-01')}`));
    expect(last()).not.toContain('from=');
    expect(screen.getByText('Filters (1)')).toBeTruthy();
    await openSheet();
    expect(screen.getAllByRole('radio', { name: 'House' })).toHaveLength(1); // only on the screen
    await fireEvent.press(screen.getByLabelText('Type'));
    await fireEvent.press(screen.getByTestId('type-hjres'));
    expect(last()).toContain('type=hjres');
    await fireEvent.press(screen.getByLabelText('Sort'));
    await fireEvent.press(screen.getByText('Least recently updated'));
    expect(last()).toContain('sort=updated-asc');
    await fireEvent.press(screen.getByLabelText('Per page'));
    await fireEvent.press(screen.getByText('100'));
    expect(last()).toContain('limit=100');
    await fireEvent.press(screen.getByLabelText(/Congress/));
    await fireEvent.press(screen.getByText(new RegExp(`^${C - 1}(st|nd|rd|th) `)));
    expect(last()).toContain(`congress=${C - 1}`);
    await fireEvent.changeText(screen.getByLabelText('Updated from'), '2025-02-02');
    await fireEvent(screen.getByLabelText('Updated from'), 'submitEditing');
    expect(last()).toContain('from=2025-02-02');
    await fireEvent.changeText(screen.getByLabelText('Updated to'), 'nope');
    expect(screen.getByText('Use YYYY-MM-DD.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Updated to'), '2025-03-03');
    await fireEvent.press(screen.getByText('Apply dates'));
    expect(last()).toContain('to=2025-03-03');
    await fireEvent.press(screen.getByText('Clear filters'));
    expect(last()).toBe('/');
    await fireEvent.press(screen.getByTestId('sheet-done'));
  });

  test('the list reads in order, each control with its role, name and state', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findByRole('header', { name: 'This Congress so far' });
    await screen.findAllByTestId('bill-row');
    expect(spoken()).toEqual([
      'header Bills',
      'header This Congress so far',
      'header Latest on bills',
      'textbox Filter this page',
      'radiogroup From',
      'radio Both (checked=true)',
      'radio House (checked=false)',
      'radio Senate (checked=false)',
      'button Filters',
      'listitem H.R. 1 One Big Beautiful Bill Act Jodey C. Arrington (R-\u2060TX), 4 supporters Older action Jan 1, 2025',
      'link One Big Beautiful Bill Act',
      'listitem H.R. 2 Second bill Newer action Jun 1, 2025',
      'link Second bill',
      'listitem S. 3 A bill with little data',
      'link A bill with little data',
      'link Next page',
      'link what this Congress works on',
      'link Open this list on congress.gov',
    ]);
  });

  test('the sheet reads in order, each field with its role, name, value and state', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ type: 'law' })} />, { config: { demoKey: true } });
    await screen.findAllByTestId('bill-row');
    await openSheet();
    expect(spoken('filter-sheet')).toEqual([
      'button Close',
      'header Filters',
      'button Done',
      `combobox Congress (expanded=false, value=${ordinal(C)} (${congressFirstYear(C)}–${congressFirstYear(C) + 2}))`,
      'combobox Type (expanded=false, value=Became law)',
      'header Updated',
      'textbox Updated from (disabled=true)',
      'textbox Updated to (disabled=true)',
      'combobox Sort (expanded=false, value=Recently updated)',
      'combobox Per page (expanded=false, value=50)',
      'link Clear filters',
    ]);
    expect(screen.getByLabelText('Updated from').props).toMatchObject({ editable: false });
    await fireEvent.press(screen.getByLabelText('Sort'));
    expect(screen.getByRole('button', { name: 'Most supporters (this page) (needs API key)' }).props.accessibilityState).toEqual({ selected: false, disabled: true });
  });

  test('a filtered link opens the filtered list', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ chamber: 'house', type: 'hr' })} />);
    await screen.findAllByTestId('bill-row');
    expect(stub.callsTo(`/api/cg/bill/${C}/hr`).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Remove filter House bills (H.R.)')).toBeTruthy();
  });

  // the row around the first link, and the direction it lays its columns in
  const rowDirection = () => {
    let n = screen.getAllByTestId('bill-row')[0] as unknown as { props: { role?: string; style?: unknown }; parent: unknown };
    while (n.props.role !== 'listitem') n = n.parent as typeof n;
    return (StyleSheet.flatten(n.props.style as never) as { flexDirection?: string }).flexDirection;
  };
  const list = () => screen.getByTestId('bills-list');

  test.each([
    [390, 'column', 16],
    [820, 'row', 32],
    [1180, 'row', 40],
  ])('at %d the rows are a %s and every filter is in the sheet', async (width, direction, gutter) => {
    await sized(width);
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    expect(rowDirection()).toBe(direction);
    expect(StyleSheet.flatten(list().props.contentContainerStyle)).toMatchObject({ padding: gutter, maxWidth: 1200 });
    expect(screen.queryByLabelText('Type')).toBeNull();
    await openSheet();
    for (const label of ['Type', 'Updated from', 'Updated to', 'Sort', 'Per page', /Congress/]) expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
  });

  // Android's 1.3 setting arrives as a float a hair under it.
  test.each([Math.fround(1.3), 1.3, 1.5])('at font scale %d the rows stack on a wide screen, their text whole', async (fontScale) => {
    await sized(820, fontScale);
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    expect(rowDirection()).toBe('column');
    expect(screen.getByText('Older action').props.numberOfLines).toBeUndefined();
  });

  test('laws have no date filter', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ type: 'law' })} />);
    await screen.findAllByTestId('bill-row');
    await openSheet();
    expect(screen.getByText('The laws list has no date filter.')).toBeTruthy();
    await pressInAll(screen, fireEvent as never);
  });

  const scrolled = (y: number) => fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 4000 }, layoutMeasurement: { width: 390, height: 900 } } });
  const seen = (index: number | null) => fireEvent(list(), 'viewableItemsChanged', { viewableItems: index === null ? [] : [{ index, key: String(index), isViewable: true, item: {} }], changed: [] });
  const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
  const relayout = () => wait(200);
  // A row the reader has stopped on.
  const atTop = async (index: number | null) => {
    await seen(index);
    await wait(300);
  };

  test('a change of width keeps the filters, the search text and the row on screen', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    const toOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    await sized(390);
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ chamber: 'house' })} />);
    await screen.findAllByTestId('bill-row');
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'bill');
    await fireEvent(screen.getByText('Latest on bills').parent!, 'layout', { nativeEvent: { layout: { height: 500, width: 390, x: 0, y: 0 } } });

    // with the heading still in view nothing is scrolled
    await scrolled(100);
    await sized(820);
    await relayout();
    expect(toIndex).not.toHaveBeenCalled();

    await scrolled(900);
    await atTop(1);
    await atTop(null);
    await sized(1180);
    await scrolled(50); // the relayout's own, not the reader's
    await atTop(0);
    await relayout();
    expect(toIndex).toHaveBeenCalledWith({ index: 1, animated: false });
    expect(screen.getByLabelText('Filter this page').props.value).toBe('bill');
    expect(screen.getByRole('radio', { name: 'House' }).props.accessibilityState.checked).toBe(true);

    // a row not drawn yet: near it first, then to it
    toIndex.mockClear();
    toOffset.mockClear();
    await fireEvent(list(), 'scrollToIndexFailed', { index: 2, averageItemLength: 100, highestMeasuredFrameIndex: 0 });
    expect(toOffset).toHaveBeenCalledWith({ offset: 700, animated: false });
    await relayout();
    expect(toIndex).toHaveBeenCalledWith({ index: 2, animated: false });

    // failing again: that was the one retry
    toOffset.mockClear();
    await fireEvent(list(), 'scrollToIndexFailed', { index: 2, averageItemLength: 100, highestMeasuredFrameIndex: 0 });
    expect(toOffset).not.toHaveBeenCalled();
  });

  test('rotation after rotation goes back to the same row, however the scrolls land', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await sized(390);
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    await scrolled(900);
    await atTop(2);
    // the rows are laid out again before the new width is heard: not the reader's rows
    await seen(0);
    await sized(820);
    await seen(0);
    await wait(300);
    expect(toIndex).toHaveBeenLastCalledWith({ index: 2, animated: false });
    // followed as more rows are measured, and once more when that stops
    toIndex.mockClear();
    await fireEvent(list(), 'contentSizeChange', 820, 5000);
    expect(toIndex).toHaveBeenCalledWith({ index: 2, animated: false });
    toIndex.mockClear();
    await wait(1100);
    expect(toIndex).toHaveBeenCalledWith({ index: 2, animated: false });
    toIndex.mockClear();
    await fireEvent(list(), 'contentSizeChange', 820, 5200);
    expect(toIndex).not.toHaveBeenCalled();
    // landing short shows the row above, which is still not the reader's
    await atTop(1);
    await sized(390);
    await relayout();
    expect(toIndex).toHaveBeenLastCalledWith({ index: 2, animated: false });
    // a drag is the reader's own: what they stop on counts again
    await fireEvent(list(), 'scrollBeginDrag');
    await scrolled(700);
    await atTop(1);
    await sized(820);
    await relayout();
    expect(toIndex).toHaveBeenLastCalledWith({ index: 1, animated: false });
  });

  test('a list that got shorter is not scrolled to a row it no longer has', async () => {
    const toIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    const toOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    await sized(390);
    stub = stubFetch(routes());
    const view = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    await scrolled(900);
    await atTop(2);
    await sized(820);
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'Second');
    await relayout();
    expect(toIndex).not.toHaveBeenCalled();
    toOffset.mockClear();
    await fireEvent(list(), 'scrollToIndexFailed', { index: 2, averageItemLength: 100, highestMeasuredFrameIndex: 0 });
    expect(toOffset).not.toHaveBeenCalled();

    // shorter between the failed scroll and the retry
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), '');
    await atTop(2);
    await sized(1180);
    await relayout();
    toIndex.mockClear();
    await fireEvent(list(), 'scrollToIndexFailed', { index: 2, averageItemLength: 100, highestMeasuredFrameIndex: 0 });
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'Second');
    await relayout();
    expect(toIndex).not.toHaveBeenCalled();
    await view.unmount();
  });

  test('tablet, official text stops at three lines; demo key has no sponsor or count', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />, { config: { demoKey: true } });
    expect((await screen.findAllByTestId('bill-row')).length).toBe(3);
    expect(screen.getByTestId('demo-banner')).toBeTruthy();
    expect(screen.getByText('Older action').props.numberOfLines).toBe(3);
    expect(screen.queryByText(/supporter/)).toBeNull();
    expect(screen.queryByText('Loading details')).toBeNull();
    await scrollAndRefresh(screen, act);
  });

  test('a new page, set in place, starts at the top', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    stub = stubFetch(routes());
    const view = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    scroll.mockClear();
    await view.rerender(<BillsScreen params={params({ offset: '20' })} />);
    expect(scroll).toHaveBeenCalledWith({ offset: 0, animated: false });
  });
});
