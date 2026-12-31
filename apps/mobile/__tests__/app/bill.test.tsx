import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Share } from 'react-native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { actionsEnvelope, billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';

// The bill screen over the real Expo Router: the tab is in the address, changed in place.
jest.unmock('expo-router');
jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Provider } from 'react-redux';
import { makeStore } from '@congress/core/store';
import { ExpoNavigatorProvider } from '~/navigation';
import BillRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/bill/[congress]/[type]/[number]';

let stub: FetchStub;
afterEach(() => {
  stub.restore();
  jest.restoreAllMocks();
});

const P = '/api/cg/bill/119/hr/1';
const wait = (ms = 1000) => act(async () => jest.advanceTimersByTime(ms));

async function open(url: string) {
  stub = stubFetch({
    [P]: { body: billEnvelope(billDetail({ textVersions: { count: 1, url: '' } })) },
    [`${P}/actions`]: { body: actionsEnvelope() },
    [`${P}/cosponsors`]: { body: { cosponsors: [], pagination: { count: 0 } } },
    [`${P}/text`]: { body: { textVersions: [{ type: 'Enrolled', date: '2025-07-01', formats: [] }] } },
  });
  const store = makeStore({ config: { demoKey: false } });
  const Layout = () => (
    <Provider store={store}>
      <ExpoNavigatorProvider>
        <Stack />
      </ExpoNavigatorProvider>
    </Provider>
  );
  const routed = await renderRouter({ _layout: Layout, index: () => null, 'bill/[congress]/[type]/[number]': BillRoute }, { initialUrl: '/' });
  await act(async () => router.push(url));
  await screen.findByTestId('bill-screen');
  await screen.findAllByRole('tab');
  await wait();
  return routed;
}
const selected = () => screen.getAllByRole('tab').find((t) => t.props.accessibilityState?.selected)?.props.accessibilityLabel as string;
const press = async (name: RegExp) => {
  await fireEvent.press(screen.getByRole('tab', { name }));
  await wait();
};

describe('bill tabs on the router', () => {
  test('a deep link opens on its tab; a tab press changes the address in place; Back leaves the bill', async () => {
    const routed = await open('/bill/119/hr/1?tab=text');
    expect(selected()).toMatch(/^Text/);
    const scroll = screen.getByTestId('bill-screen');
    const calls = () => stub.callsTo(P).length + stub.callsTo(`${P}/actions`).length + stub.callsTo(`${P}/cosponsors`).length;
    const before = calls();

    await press(/^Related/);
    expect(routed.getSearchParams()).toMatchObject({ tab: 'related' });
    expect(selected()).toMatch(/^Related/);
    await press(/^Cosponsors/);
    expect(routed.getSearchParams().tab).toBeUndefined();
    expect(selected()).toMatch(/^Cosponsors/);
    // the same screen, scrolled where it was, with nothing asked again
    expect(screen.getByTestId('bill-screen')).toBe(scroll);
    expect(calls()).toBe(before);

    await act(async () => router.back());
    await wait();
    expect(routed.getPathname()).toBe('/');
  });

  test('an address in the other case changes tab in place too', async () => {
    const routed = await open('/bill/119/HR/1');
    await press(/^Related/);
    expect(routed.getSearchParams()).toMatchObject({ tab: 'related' });
    await act(async () => router.back());
    await wait();
    expect(routed.getPathname()).toBe('/');
  });

  test('an unknown tab opens Cosponsors', async () => {
    await open('/bill/119/hr/1?tab=nonsense');
    expect(selected()).toMatch(/^Cosponsors/);
  });

  test("Share sends the tab's address", async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await open('/bill/119/hr/1');
    await press(/^Text/);
    await fireEvent.press(screen.getByTestId('share-button'));
    expect(JSON.stringify(share.mock.calls[0])).toContain('/bill/119/hr/1?tab=text');
  });
});
