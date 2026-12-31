import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { memberListItem, memberListItemHouse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import { SEARCH_PAUSE_MS } from '@congress/core/views/members';

// The Members screen over the real Expo Router: a state, a search and a page change the
// screen's params in place.
jest.unmock('expo-router');
// Counts how often the map is drawn.
jest.mock('@congress/ui', () => {
  const actual = jest.requireActual<typeof import('@congress/ui')>('@congress/ui');
  return { ...actual, StateTileMap: jest.fn(actual.StateTileMap) };
});

import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Provider } from 'react-redux';
import { makeStore } from '@congress/core/store';
import { StateTileMap } from '@congress/ui';
import { ExpoNavigatorProvider } from '~/navigation';
import MembersRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/members';

let stub: FetchStub;
beforeEach(() => {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 } as ScaledSize);
});
afterEach(() => {
  stub.restore();
  jest.restoreAllMocks();
});

const people = [
  ...Array.from({ length: 60 }, (_, i) => memberListItem({ bioguideId: `M${i}`, name: `Wyden${String(i).padStart(2, '0')}, Ron` })),
  memberListItemHouse({ terms: { item: [{ chamber: 'House of Representatives', startYear: 2017 }] } }),
];
const wait = (ms = 0) => act(async () => jest.advanceTimersByTime(ms));
const drawn = () => jest.mocked(StateTileMap).mock.calls.length;

async function open() {
  stub = stubFetch({ [`/api/cg/member/congress/${currentCongress()}`]: { body: membersEnvelope(people) } });
  const store = makeStore({ config: { demoKey: false } });
  const Layout = () => (
    <Provider store={store}>
      <ExpoNavigatorProvider>
        <Stack />
      </ExpoNavigatorProvider>
    </Provider>
  );
  const routed = await renderRouter({ _layout: Layout, index: () => null, members: MembersRoute }, { initialUrl: '/' });
  await act(async () => router.push('/members'));
  await screen.findAllByTestId('member-row');
  // The map draws its tiles once it knows its width.
  for (const view of screen.container.queryAll((n) => typeof n.props.onLayout === 'function'))
    await fireEvent(view, 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } } });
  await wait(1000);
  return routed;
}

describe('Members on the router', () => {
  test('typing keeps the field, and typing and paging leave the map alone', async () => {
    const routed = await open();
    const field = screen.getByLabelText('Name or state');
    const before = drawn();

    await fireEvent.changeText(field, 'wyd');
    await wait(SEARCH_PAUSE_MS);
    await wait();
    expect(routed.getPathnameWithParams()).toBe('/members?q=wyd');
    expect(screen.getByLabelText('Name or state')).toBe(field);

    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    await wait();
    expect(routed.getSearchParams()).toMatchObject({ q: 'wyd', offset: '50' });
    expect(screen.getByText('Showing 51 to 60 of 60 members')).toBeTruthy();
    expect(screen.getByLabelText('Name or state')).toBe(field);
    expect(drawn()).toBe(before);

    // Clearing the search drops the param, not just sets it empty.
    await fireEvent.changeText(field, '');
    await wait(SEARCH_PAUSE_MS);
    await wait();
    expect(routed.getSearchParams().q).toBeUndefined();
    expect(screen.getByText('Showing 1 to 50 of 61 members')).toBeTruthy();
  });

  test('a state replaces what the screen shows, so Back leaves Members', async () => {
    const routed = await open();
    await fireEvent.changeText(screen.getByLabelText('Name or state'), 'arr');
    await wait(SEARCH_PAUSE_MS);
    await wait();
    const before = drawn();
    await fireEvent.press(screen.getByRole('link', { name: /Texas: 1 member/ }));
    await wait();
    expect(routed.getSearchParams()).toMatchObject({ state: 'TX', q: 'arr' });
    expect(screen.getByLabelText('Name or state').props.value).toBe('arr');
    expect(screen.getAllByTestId('member-row')).toHaveLength(1);
    expect(drawn()).toBeGreaterThan(before);
    await act(async () => router.back());
    await wait();
    expect(routed.getPathname()).toBe('/');
  });
});
