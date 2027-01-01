import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { fingerprint, fingerprintEmpty, fingerprintPending, fpBill, fpMember } from '@congress/test-utils/fixtures/fingerprint';
import { currentCongress } from '@congress/core/format';
import type { Fingerprint, FPScope } from '@congress/core/fingerprint';
import { fingerprintSentence, fingerprintTitle, KEY_TITLE, FAILED_TITLE, NO_BILLS } from '@congress/core/fingerprintWords';
import { FingerprintScreen } from './FingerprintScreen';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
  jest.useRealTimers();
  Dimensions.set({ window: WINDOW });
});

const WINDOW = Dimensions.get('window');
const sized = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
const none: FPScope = { party: '', state: '', chamber: '' };
const props = (congress: number, scope: Partial<FPScope> = {}, area = '', offset = 0) => ({ congress, scope: { ...none, ...scope }, area, offset });
const big = () =>
  fingerprint({ bills: Array.from({ length: 60 }, (_, i) => fpBill({ member: i % 4, number: String(500 + i), area: i % 2, title: `Bill ${i}` })) });
// The native pieces a scroll to a block goes through, with the block 500 points down.
function measured(y = 500) {
  const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number, w: number, h: number) => void) => void> };
  native.measureLayout.mockImplementation((_inner, cb) => cb(0, y, 0, 100));
  const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
  proto.getInnerViewRef!.mockReturnValue({});
  proto.scrollTo!.mockClear();
  return proto.scrollTo!;
}
const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
type Navigator = { push: jest.Mock; replace: jest.Mock };
// A quiet button is pulled left by its own padding, so its words start with the text above.
const pulledBack = (...buttons: { props: { style?: unknown } }[]) => {
  for (const { props } of buttons) {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    expect(StyleSheet.flatten(style as never)).toMatchObject({ marginLeft: -9 });
  }
};
const lastPush = (n: unknown) => String((n as Navigator).push.mock.calls.at(-1)?.[0]);
const bars = (label: string) => within(screen.getByLabelText(label)).queryAllByRole('togglebutton').map((b) => b.props.accessibilityLabel as string);
const choose = async (field: string, option: string) => {
  await fireEvent.press(screen.getByRole('combobox', { name: field }));
  await fireEvent.press(screen.getByRole('button', { name: option }));
};
/** The width of the column a filter sits in. */
function columnWidth(field: string) {
  let n = screen.getByRole('combobox', { name: field }).parent;
  while (n && !String(StyleSheet.flatten(n.props.style as never)?.['width'] ?? '').endsWith('%')) n = n.parent;
  return StyleSheet.flatten(n?.props.style as never)?.['width'];
}
const manyAreas = (): Fingerprint =>
  fingerprint({
    areas: Array.from({ length: 15 }, (_, i) => `Area ${String(i + 1).padStart(2, '0')}`),
    bills: Array.from({ length: 15 }, (_, i) => Array.from({ length: 16 - i }, (_, j) => fpBill({ number: `${i * 100 + j}`, area: i }))).flat(),
  });
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

describe('FingerprintScreen', () => {
  const loaded = () => screen.findByLabelText(/^Became law:/);

  test('the title, filters, totals and subject bars are the shared ones, in the same order', async () => {
    stub = stubFetch({ '/api/fingerprint/101': { body: fingerprint() } });
    const release = stub.hold();
    await renderWithStore(<FingerprintScreen {...props(101)} />);
    expect(screen.getByText('Loading the fingerprint…')).toBeTruthy();
    // The title and filters are there before the data.
    expect(screen.getByRole('header', { name: fingerprintTitle(101, none, currentCongress()) })).toBeTruthy();
    expect(screen.queryByLabelText(/^Became law/)).toBeNull();
    await act(async () => release());
    await loaded();
    expect(screen.getByText(fingerprintSentence(101, none))).toBeTruthy();
    expect(screen.getAllByRole('combobox').map((c) => c.props.accessibilityLabel)).toEqual(['Congress', 'Party', 'State', 'Chamber']);
    for (const name of ['Bills and resolutions: 6', 'Members who introduced one: 4', 'Passed a chamber: 3', 'Became law: 1']) expect(screen.getByLabelText(name)).toBeTruthy();
    expect(screen.getByText(/50% of the bills passed a chamber and 16\.7% became law\./)).toBeTruthy();
    expect(screen.getByText('2 policy areas.', { exact: false })).toBeTruthy();
    expect(bars('Bills by policy area')).toEqual(['Taxation, 3', 'Health, 2']);
    expect(screen.getByText('Where they stand')).toBeTruthy();
    expect(screen.getByLabelText('Where they stand')).toBeTruthy();
    expect(screen.getByText('Introduced per month')).toBeTruthy();
    expect(screen.getByTestId('chart:MonthBars')).toBeTruthy();
    expect(screen.queryByTestId('chart:Treemap')).toBeNull();
    expect(screen.queryByTestId('bill-row')).toBeNull();
    pulledBack(screen.getByRole('link', { name: 'Open the bills list' }), screen.getByRole('button', { name: 'Rebuild' }));
    expect(screen.getByText('By party')).toBeTruthy();
    expect(screen.getByText('By state')).toBeTruthy();
    await sweep();
  });

  test('one tap on a bar lists its bills; the title opens the bill and the name the member', async () => {
    stub = stubFetch({ '/api/fingerprint/102': { body: fingerprint() } });
    const { navigator, rerender } = await renderWithStore(<FingerprintScreen {...props(102)} />);
    await loaded();
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Taxation, 3' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/102?area=Taxation', { scroll: false });
    await rerender(<FingerprintScreen {...props(102, {}, 'Taxation')} />);
    expect(screen.getByRole('togglebutton', { name: 'Taxation, 3' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('3 bills · Whole Congress')).toBeTruthy();
    expect(screen.getAllByTestId('bill-row')).toHaveLength(3);
    expect(screen.getAllByText(/^(H\.R\.|S\.) \d+$/).map((n) => n.props.children)).toEqual(['H.R. 202', 'S. 102', 'S. 100']);
    // The tile's label, the "Where they stand" bar and the first row's status.
    expect(screen.getAllByText('Became law')).toHaveLength(3);
    await fireEvent.press(screen.getAllByTestId('bill-row')[0]!);
    expect(lastPush(navigator)).toBe('/bill/102/hr/202');
    await fireEvent.press(screen.getAllByTestId('sponsor-link')[0]!);
    expect(lastPush(navigator)).toBe('/member/I000001');
    await fireEvent.press(screen.getByRole('togglebutton', { name: 'Taxation, 3' }));
    expect(lastPush(navigator)).toBe('/fingerprint/102');
    await fireEvent.press(screen.getByRole('link', { name: 'Close' }));
    expect(lastPush(navigator)).toBe('/fingerprint/102');
  });

  test('a link that names a subject moves to its bills at once; paging them does not move again', async () => {
    const scrollTo = measured();
    const many = fingerprint({ bills: Array.from({ length: 120 }, (_, i) => fpBill({ member: i % 4, number: String(700 + i), area: 0, title: `Bill ${i}` })) });
    stub = stubFetch({ '/api/fingerprint/111': { body: many } });
    const { navigator, rerender } = await renderWithStore(<FingerprintScreen {...props(111, {}, 'Taxation')} />);
    expect(await screen.findAllByTestId('bill-row')).toHaveLength(50);
    await wait(150);
    expect(scrollTo.mock.calls).toEqual([[{ y: 492, animated: false }]]);
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/111?area=Taxation&offset=50', { scroll: false });
    await rerender(<FingerprintScreen {...props(111, {}, 'Taxation', 50)} />);
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();
    expect(screen.getByText('Bill 69')).toBeTruthy();
    await wait(150);
    expect(scrollTo.mock.calls).toHaveLength(1);
  });

  test('the twelve largest subjects show; "Show all" opens the rest and closes them', async () => {
    stub = stubFetch({ '/api/fingerprint/112': { body: manyAreas() } });
    await renderWithStore(<FingerprintScreen {...props(112)} />);
    await loaded();
    expect(bars('Bills by policy area')).toHaveLength(12);
    expect(screen.getByText('The twelve largest of 15 policy areas.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
    expect(bars('Bills by policy area')).toHaveLength(15);
    expect(screen.getByText('All 15 policy areas.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show the twelve largest' }));
    expect(bars('Bills by policy area')).toHaveLength(12);
  });

  test('a chosen subject past the twelfth starts the list open', async () => {
    stub = stubFetch({ '/api/fingerprint/113': { body: manyAreas() } });
    await renderWithStore(<FingerprintScreen {...props(113, {}, 'Area 14')} />);
    await loaded();
    expect(bars('Bills by policy area')).toHaveLength(15);
    expect(screen.getByRole('button', { name: 'Show the twelve largest' })).toBeTruthy();
  });

  test('bills with no area have a way to them, and a way back', async () => {
    stub = stubFetch({ '/api/fingerprint/114': { body: fingerprint() } });
    const { navigator, rerender } = await renderWithStore(<FingerprintScreen {...props(114)} />);
    pulledBack(await screen.findByRole('button', { name: '1 bill has no area yet.' }));
    await fireEvent.press(screen.getByRole('button', { name: '1 bill has no area yet.' }));
    const href = lastPush(navigator);
    expect(href).toContain('area=');
    await rerender(<FingerprintScreen {...props(114, {}, new URLSearchParams(href.split('?')[1]).get('area')!)} />);
    expect(screen.getByText('1 bill · Whole Congress')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '1 bill has no area yet.' }));
    expect(lastPush(navigator)).toBe('/fingerprint/114');
  });

  test('the four filters go to the choice', async () => {
    stub = stubFetch({ '/api/fingerprint/115': { body: fingerprint() } });
    const { navigator } = await renderWithStore(<FingerprintScreen {...props(115, { chamber: 'senate' })} />);
    await loaded();
    await choose('Party', 'Republican');
    expect(lastPush(navigator)).toBe('/fingerprint/115?party=R&chamber=senate');
    await choose('Chamber', 'Both chambers');
    expect(lastPush(navigator)).toBe('/fingerprint/115');
    // State is a sheet you can type in, territories included.
    await fireEvent.press(screen.getByRole('combobox', { name: 'State' }));
    await fireEvent.changeText(screen.container.queryAll((i) => typeof i.props.onChangeText === 'function')[0] as never, 'Guam');
    expect(screen.getByRole('button', { name: 'Guam' })).toBeTruthy();
    await fireEvent.changeText(screen.container.queryAll((i) => typeof i.props.onChangeText === 'function')[0] as never, 'Texas');
    await fireEvent.press(screen.getByRole('button', { name: 'Texas' }));
    expect(lastPush(navigator)).toBe('/fingerprint/115?state=TX&chamber=senate');
    await choose('Congress', '114th, 2015 to 2016');
    expect(lastPush(navigator)).toBe('/fingerprint/114?chamber=senate');
  });

  test('a party shows its share of each area; the state map switches measure', async () => {
    await sized(1024);
    stub = stubFetch({ '/api/fingerprint/103': { body: big() } });
    await renderWithStore(<FingerprintScreen {...props(103, { party: 'R' })} />);
    expect(await screen.findByText('Share of each area')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Per member' }));
    await sweep();
  });

  test('a state compares first, then lists its bills, then its members', async () => {
    stub = stubFetch({ '/api/fingerprint/104': { body: fingerprint() } });
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'TX' }, 'Taxation')} />);
    expect(await screen.findAllByTestId('member-row')).toHaveLength(2);
    const all = JSON.stringify(screen.toJSON());
    const order = ['Compared with the whole Congress', 'bill-row', 'member-row', 'Where they stand'].map((x) => all.indexOf(x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(0);
    await sweep();
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'TX', party: 'R', chamber: 'senate' })} />);
    expect(await screen.findByText('Compared with all Republicans')).toBeTruthy();
  });

  test('a tablet shows the same member rows', async () => {
    await sized(1024);
    stub = stubFetch({ '/api/fingerprint/118': { body: fingerprint() } });
    await renderWithStore(<FingerprintScreen {...props(118, { state: 'TX' })} />);
    expect(await screen.findAllByTestId('member-row')).toHaveLength(2);
  });

  test('a choice with no bills says so, with no empty charts', async () => {
    stub = stubFetch({ '/api/fingerprint/105': { body: fingerprint({ members: [fpMember({ state: 'OR' })], bills: [fpBill()] }) } });
    await renderWithStore(<FingerprintScreen {...props(105, { state: 'WY' })} />);
    expect(await screen.findByText(NO_BILLS)).toBeTruthy();
    expect(screen.getByLabelText('Bills and resolutions: 0')).toBeTruthy();
    expect(screen.queryByText('By subject')).toBeNull();
    expect(screen.queryByText('Where they stand')).toBeNull();
    expect(screen.getByText('No one in this scope.')).toBeTruthy();
  });

  test('a new Congress with nothing yet points to the one before', async () => {
    jest.useFakeTimers({ advanceTimers: true, now: Date.UTC(2027, 0, 5) });
    stub = stubFetch({ '/api/fingerprint/120': { body: fingerprintEmpty({ congress: 120 }) } });
    const { navigator } = await renderWithStore(<FingerprintScreen {...props(120)} />);
    await fireEvent.press(await screen.findByRole('link', { name: /119th/ }));
    expect(lastPush(navigator)).toBe('/fingerprint/119');
    expect(screen.queryByLabelText(/^Became law/)).toBeNull();
    expect(screen.queryByText('Where they stand')).toBeNull();
  });

  test('building: progress with a total, listing members, then loaded', async () => {
    let n = 0;
    stub = stubFetch({ '/api/fingerprint/106': () => (++n === 1 ? { status: 202, body: fingerprintPending({ done: 5, total: 50 }) } : n === 2 ? { status: 202, body: fingerprintPending({ done: 0, total: 0 }) } : { body: fingerprint() }) });
    jest.useFakeTimers({ advanceTimers: true });
    await renderWithStore(<FingerprintScreen {...props(106)} />);
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    await waitFor(() => expect(screen.getByText(/members$/)).toBeTruthy());
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    await waitFor(() => expect(screen.getByText('Listing the members of this Congress…')).toBeTruthy());
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(await loaded()).toBeTruthy();
  });

  test('a failure offers to try again; Rebuild asks for fresh data', async () => {
    let fail = true;
    stub = stubFetch({ '/api/fingerprint/107': () => (fail ? { status: 500, body: { error: 'boom' } } : { body: fingerprint() }) });
    await renderWithStore(<FingerprintScreen {...props(107)} />);
    expect(await screen.findByText(FAILED_TITLE)).toBeTruthy();
    expect(screen.getByText('boom')).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await loaded();
    expect(screen.getByText(/^Built from each member’s sponsored legislation on congress\.gov · updated /)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Rebuild' }));
    await loaded();
    expect(stub.calls.at(-1)?.query.get('fresh')).toBe('1');
  });

  test('the demo key asks for a key, and the filters stay', async () => {
    stub = stubFetch({});
    await renderWithStore(<FingerprintScreen {...props(108)} />, { config: { demoKey: true } });
    expect(screen.getByText(KEY_TITLE)).toBeTruthy();
    expect(screen.getByTestId('key-required')).toBeTruthy();
    expect(screen.getAllByRole('combobox')).toHaveLength(4);
    expect(stub.calls).toEqual([]);
  });

  test.each([
    [320, 1, '100%'],
    [320, 2, '100%'],
    [390, 1, '100%'],
    [390, 1.3, '100%'],
    [820, 1, '50%'],
    [820, 1.3, '50%'],
    [820, 2, '100%'],
  ])('at %i points and text %f the filters are %s wide and every control is 44 points tall', async (width, scale, expected) => {
    await sized(width, scale);
    stub = stubFetch({ '/api/fingerprint/116': { body: fingerprint() } });
    await renderWithStore(<FingerprintScreen {...props(116, {}, 'Taxation')} />);
    await loaded();
    for (const field of ['Congress', 'Party', 'State', 'Chamber']) expect(columnWidth(field)).toBe(expected);
    const tall = [screen.getAllByTestId('bill-row')[0]!, screen.getAllByTestId('sponsor-link')[0]!, screen.getByRole('togglebutton', { name: 'Health, 2' }), screen.getByRole('link', { name: 'Close' }), screen.getByRole('button', { name: 'Rebuild' })];
    for (const el of tall) expect(StyleSheet.flatten(typeof el.props.style === 'function' ? el.props.style({ pressed: false }) : el.props.style).minHeight).toBeGreaterThanOrEqual(44);
    for (const field of screen.getAllByRole('combobox')) expect(StyleSheet.flatten(field.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(screen.container.queryAll((i) => typeof i.props.numberOfLines === 'number' && String(i.props.children).includes('A tax bill'))).toEqual([]);
  });

  test('a rotation goes back to what was on screen', async () => {
    const scrollTo = measured(120);
    await sized(390);
    stub = stubFetch({ '/api/fingerprint/117': { body: fingerprint() } });
    await renderWithStore(<FingerprintScreen {...props(117)} />);
    await loaded();
    await fireEvent.scroll(screen.getByTestId('fingerprint-screen'), { nativeEvent: { contentOffset: { x: 0, y: 200 }, layoutMeasurement: { width: 390, height: 800 } } });
    scrollTo.mockClear();
    await sized(844);
    await wait(200);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
  });
});
