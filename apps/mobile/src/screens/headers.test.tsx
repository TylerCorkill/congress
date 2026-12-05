import type { ReactNode } from 'react';
import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { congressApi } from '@congress/api/generated';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { ScreenScroll } from './kit';
import { DetailScreen, LinkText, SourceCard } from './browse/kit';

// A copy of the shared expo-router mock whose Stack.Screen records its props, so the header buttons
// the screens pass as `options.headerRight` can be drawn and used.
const mockScreens: { options?: { title?: string; headerRight?: () => ReactNode } }[] = [];
jest.mock('expo-router', () => {
  const React = require('react');
  const { View } = require('react-native');
  const passthrough = ({ children }: { children?: ReactNode }) => React.createElement(View, null, children);
  return {
    router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn() },
    useLocalSearchParams: jest.fn(() => ({ chamber: 'house' })),
    useGlobalSearchParams: jest.fn(() => ({})),
    usePathname: jest.fn(() => '/bill/119/hr/1'),
    useSegments: jest.fn(() => ['(tabs)', '(bills)', 'bill']),
    Stack: Object.assign(passthrough, {
      Screen: (p: (typeof mockScreens)[number]) => {
        mockScreens.push(p);
        return null;
      },
    }),
  };
});

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  mockScreens.length = 0;
});

describe('header share buttons', () => {
  test('ScreenScroll offers sharing unless told not to', async () => {
    await renderWithStore(
      <ScreenScroll title="A page" onRefresh={() => {}}>
        <RNText>body</RNText>
      </ScreenScroll>,
    );
    const right = mockScreens.at(-1)!.options!.headerRight!;
    expect(right).toBeTruthy();
    await renderWithStore(<>{right()}</>);
    expect(screen.getByTestId('share-button')).toBeTruthy();
    mockScreens.length = 0;
    await renderWithStore(
      <ScreenScroll title="Plain" share={false}>
        <RNText>body</RNText>
      </ScreenScroll>,
    );
    expect(mockScreens.at(-1)!.options!.headerRight).toBeUndefined();
  });

  test('DetailScreen (Browse) has a share button too', async () => {
    await renderWithStore(
      <DetailScreen title="A record">
        <RNText>body</RNText>
      </DetailScreen>,
    );
    await renderWithStore(<>{mockScreens.at(-1)!.options!.headerRight!()}</>);
    expect(screen.getByTestId('share-button')).toBeTruthy();
  });
});

describe('Browse kit pieces', () => {
  test('LinkText without a link is plain text with its sub line', async () => {
    await renderWithStore(
      <>
        <LinkText href={null} sub="and more">
          Plain
        </LinkText>
        <LinkText href={undefined}>Bare</LinkText>
        <LinkText href="https://www.congress.gov/x">External</LinkText>
        <LinkText href="/bill/119/hr/1" sub="s">
          Internal
        </LinkText>
      </>,
    );
    expect(screen.getByText('and more')).toBeTruthy();
    await fireEvent.press(screen.getByText(/External/));
    await fireEvent.press(screen.getByText(/Internal/));
  });

  test.each([
    [30, /cached 1 min|cached 30 min|min/],
    [7200, /2 h/],
    [86400, /1 day$/],
    [172800 * 2, /4 days/],
  ])('SourceCard shows when it was fetched and a %is cache', async (ttl, re) => {
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: { bill: {} }, headers: { 'X-Fetched-At': String(Date.now() - 7_200_000), 'X-Cache-TTL': String(ttl) } },
    });
    const { store } = await renderWithStore(<SourceCard apiPath="bill/119/hr/1" />);
    await store.dispatch(congressApi.endpoints.getBill.initiate({ congress: 119, billType: 'hr', billNumber: 1 }));
    expect(await screen.findByText(/Fetched/)).toBeTruthy();
    expect(screen.getByText(re)).toBeTruthy();
  });
});
