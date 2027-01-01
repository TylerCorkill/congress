import { describe, expect, jest, test } from '@jest/globals';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

// Links to a search that opens one record, through the real Expo Router.
jest.unmock('expo-router');
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const mock = require('react-native-safe-area-context/jest/mock').default;
  const initialMetrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 34 } };
  const SafeAreaProvider = ({ children }: { children: unknown }) => React.createElement(mock.SafeAreaProvider, { initialMetrics }, children);
  return { ...mock, SafeAreaProvider };
});

import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { makeStore } from '@congress/core/store';
import { useSearch } from '@congress/core/views/search';
import { Provider } from 'react-redux';
import SearchRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/search';
import TabsLayout from '../../app/(tabs)/_layout';
import { deepLinkHref, ExpoNavigatorProvider, openDeepLink, useKeptUnder } from '../../src/navigation';

// The real route, with the screen cut down to what it opens and what it holds.
jest.mock('~/screens/SearchScreen', () => ({ SearchScreen: (p: { q: string; congress: number }) => mockBox(p) }));
function mockBox(p: { q: string; congress: number }) {
  return <Box {...p} />;
}
function Box(p: { q: string; congress: number }) {
  const s = useSearch(p);
  const kept = useKeptUnder();
  return (
    <>
      <Text>{kept ? 'kept' : 'not kept'}</Text>
      <Text>{`box:${s.value}`}</Text>
      <Text onPress={s.submit}>submit</Text>
    </>
  );
}

const shared = require('../../app/(tabs)/(bills,members,votes,browse,search)/_layout');

// Like AppProviders: nothing until /api/config is in, then the providers and the Stack at once.
function Root() {
  const [store] = useState(() => makeStore({ config: { demoKey: false } }));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 200);
    return () => clearTimeout(t);
  }, []);
  if (!ready) return <Text>Connecting</Text>;
  return (
    <Provider store={store}>
      <ExpoNavigatorProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </ExpoNavigatorProvider>
    </Provider>
  );
}
const page = (name: string) => {
  const Page = () => <Text>{name}</Text>;
  return Page;
};
const G = '(tabs)/(bills,members,votes,browse,search)';
const routes = {
  _layout: Root,
  '(tabs)/_layout': TabsLayout,
  [`${G}/_layout`]: shared,
  [`${G}/index`]: page('bills list'),
  [`${G}/members`]: page('members list'),
  [`${G}/votes`]: page('votes list'),
  [`${G}/browse/index`]: page('hub'),
  [`${G}/search`]: SearchRoute,
  [`${G}/treaty/[congress]/[number]/index`]: page('one treaty'),
  [`${G}/bill/[congress]/[type]/[number]/index`]: page('one bill'),
};

const LINK = '/search?q=Treaty%20Doc.%20117-1';
const QUERY = 'box:Treaty Doc. 117-1';
const tick = () => act(async () => void jest.advanceTimersByTime(1000));
let routed: Awaited<ReturnType<typeof renderRouter>>;
const open = async (initialUrl: string) => {
  routed = await renderRouter(routes as never, { initialUrl });
  await tick();
  await tick();
};
const run = async (fn: () => void) => {
  await act(async () => fn());
  await tick();
  await tick();
};
const at = () => [routed.getPathname(), (routed.getSegments() as string[])[1]];
const pressSearchTab = () => run(() => void fireEvent.press(screen.getAllByLabelText(/^Search/)[0]!));

// Back shows the search with its query, which doesn't open the record again, and the tab works.
async function backToTheSearch() {
  await run(() => router.back());
  expect(at()).toEqual(['/search', '(search)']);
  expect(screen.getByText(QUERY)).toBeTruthy();
  expect(screen.getByText('kept')).toBeTruthy();
  await pressSearchTab();
  expect(routed.getPathname()).toBe('/search');
}

describe('a link to a search that opens one record', () => {
  test('cold: the record in the Search tab, the search under it', async () => {
    await open(deepLinkHref(LINK));
    expect(at()).toEqual(['/treaty/117/1', '(search)']);
    await backToTheSearch();
  });

  test('cold: pressing the Search tab on the record goes back to the search', async () => {
    await open(deepLinkHref(LINK));
    await pressSearchTab();
    expect(at()).toEqual(['/search', '(search)']);
    expect(screen.getByText(QUERY)).toBeTruthy();
  });

  test.each(['/(tabs)/(members)/members', '/(tabs)/(search)/search', '/(tabs)/(bills)'])('while running, from %s', async (from) => {
    await open(from);
    await run(() => openDeepLink(LINK));
    expect(at()).toEqual(['/treaty/117/1', '(search)']);
    await backToTheSearch();
  });

  test('the same link again after Back opens the record again', async () => {
    await open('/(tabs)/(members)/members');
    await run(() => openDeepLink(LINK));
    await run(() => router.back());
    await run(() => openDeepLink(LINK));
    expect(at()).toEqual(['/treaty/117/1', '(search)']);
    await backToTheSearch();
  });

  test('a bill number with its Congress', async () => {
    await open(deepLinkHref('/search?q=119%20hr%201'));
    expect(at()).toEqual(['/bill/119/hr/1', '(search)']);
    await run(() => router.back());
    expect(screen.getByText('box:119 hr 1')).toBeTruthy();
  });

  test('a typed search still gives its place to the record, so Back passes over it', async () => {
    await open('/(tabs)/(search)/search');
    await run(() => router.push('/(tabs)/(search)/search?q=Treaty%20Doc.%20117-1'));
    expect(at()).toEqual(['/treaty/117/1', '(search)']);
    await run(() => router.back());
    expect(at()).toEqual(['/search', '(search)']);
    expect(screen.getByText('box:')).toBeTruthy();
    expect(screen.getByText('not kept')).toBeTruthy();
    expect(screen.queryByText(QUERY)).toBeNull();
  });
});
