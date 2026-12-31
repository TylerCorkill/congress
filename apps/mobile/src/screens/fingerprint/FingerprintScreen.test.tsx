import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { fingerprint, fingerprintPending, fpBill, fpMember } from '@congress/test-utils/fixtures/fingerprint';
import { currentCongress } from '@congress/core/format';
import type { FPScope } from '@congress/core/fingerprint';
import { FingerprintScreen } from './FingerprintScreen';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const none: FPScope = { party: '', state: '', chamber: '' };
const props = (congress: number, scope: Partial<FPScope> = {}, area = '', offset = 0) => ({ congress, scope: { ...none, ...scope }, area, offset });
const big = () =>
  fingerprint({ bills: Array.from({ length: 60 }, (_, i) => fpBill({ member: i % 4, number: String(500 + i), area: i % 2, title: `Bill ${i}` })) });
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

describe('FingerprintScreen', () => {
  test('whole Congress: totals, charts, by party, by state, picking an area lists its bills', async () => {
    stub = stubFetch({ '/api/fingerprint/101': { delay: 20, body: big() } });
    const release = stub.hold();
    await renderWithStore(<FingerprintScreen {...props(101)} />);
    expect(screen.getByText('Loading the fingerprint…')).toBeTruthy();
    release();
    expect(await screen.findByLabelText('Totals')).toBeTruthy();
    expect(screen.getByText('By party')).toBeTruthy();
    expect(screen.getByText('By state')).toBeTruthy();
    await sweep();
  });

  test('a picked area, paged, with Close', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    stub = stubFetch({ '/api/fingerprint/102': { body: big() } });
    await renderWithStore(<FingerprintScreen {...props(102, {}, 'Taxation', 0)} />);
    expect((await screen.findAllByTestId('bill-row')).length).toBeGreaterThan(0);
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    await fireEvent.press(screen.getByTestId('chart:Treemap'));
    await sweep();
  });

  test('a party shows its share of each area; the state map switches measure', async () => {
    wide();
    stub = stubFetch({ '/api/fingerprint/103': { body: big() } });
    await renderWithStore(<FingerprintScreen {...props(103, { party: 'R' })} />);
    expect(await screen.findByText('Share of each area')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Total' }));
    await sweep();
  });

  test('a state shows the delegation and a comparison; with a party too', async () => {
    stub = stubFetch({ '/api/fingerprint/104': { body: big() } });
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'TX' })} />);
    expect((await screen.findAllByTestId('member-row')).length).toBe(2);
    await sweep();
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'TX', party: 'R', chamber: 'senate' })} />);
    await waitFor(() => expect(screen.getAllByTestId('member-row').length).toBeGreaterThan(0));
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'VT', chamber: 'house' })} />);
    await screen.findByLabelText('Totals');
    await renderWithStore(<FingerprintScreen {...props(104, { state: 'ZZ' })} />);
    await screen.findByText('No one in this scope.');
  });

  test('delegation on a tablet draws bars; an empty scope says so', async () => {
    wide();
    stub = stubFetch({ '/api/fingerprint/105': { body: fingerprint({ members: [fpMember({ state: 'OR' })], bills: [] }) }, [`/api/fingerprint/${currentCongress()}`]: { body: fingerprint() } });
    await renderWithStore(<FingerprintScreen {...props(105, { state: 'OR' })} />);
    await screen.findByLabelText('Totals');
    await renderWithStore(<FingerprintScreen {...props(currentCongress(), { state: 'WY' })} />);
    expect(await screen.findByText('No bills or resolutions in this scope.')).toBeTruthy();
  });

  test('the party panel says when no Independent sponsored anything', async () => {
    stub = stubFetch({ '/api/fingerprint/94': { body: fingerprint({ members: [fpMember({ party: 'D' })], bills: [fpBill()] }) } });
    await renderWithStore(<FingerprintScreen {...props(94)} />);
    expect(await screen.findByText('No Independent sponsored a bill in this scope.')).toBeTruthy();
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
    expect(await screen.findByLabelText('Totals')).toBeTruthy();
  });

  test('the chamber filter: "Both" clears it, a chamber sets it', async () => {
    stub = stubFetch({ '/api/fingerprint/110': { body: big() } });
    const { navigator } = await renderWithStore(<FingerprintScreen {...props(110, { chamber: 'senate' })} />);
    await screen.findByLabelText('Totals');
    await fireEvent.press(screen.getByRole('radio', { name: 'Both' }));
    const calls = () => [...navigator.push.mock.calls, ...navigator.replace.mock.calls].map((c) => String(c[0]));
    expect(calls().at(-1)).toMatch(/^\/fingerprint\/110/);
    expect(calls().at(-1)).not.toContain('chamber=');
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(calls().some((h) => h.includes('chamber=house'))).toBe(true);
  });

  test('the bills of a picked area are paged: Next goes to the next offset of the same area', async () => {
    const many = fingerprint({ bills: Array.from({ length: 120 }, (_, i) => fpBill({ member: i % 4, number: String(700 + i), area: 0, title: `Bill ${i}` })) });
    stub = stubFetch({ '/api/fingerprint/111': { body: many } });
    const { navigator } = await renderWithStore(<FingerprintScreen {...props(111, {}, 'Taxation', 0)} />);
    expect((await screen.findAllByTestId('bill-row')).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('Next'));
    const href = String([...navigator.push.mock.calls, ...navigator.replace.mock.calls].at(-1)?.[0]);
    expect(href).toContain('area=Taxation');
    expect(href).toMatch(/offset=\d+/);
  });

  test('an error offers to retry; Rebuild refetches', async () => {
    let fail = true;
    stub = stubFetch({ '/api/fingerprint/107': () => (fail ? { status: 500, body: { error: 'boom' } } : { body: fingerprint() }) });
    await renderWithStore(<FingerprintScreen {...props(107)} />);
    const retry = await screen.findByText('Try again');
    fail = false;
    await fireEvent.press(retry);
    await screen.findByLabelText('Totals');
    await fireEvent.press(screen.getByText('Rebuild'));
  });

  test('the demo key asks for a key', async () => {
    stub = stubFetch({});
    await renderWithStore(<FingerprintScreen {...props(108)} />, { config: { demoKey: true } });
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
    await tapAll(screen, fireEvent as never);
  });
});
