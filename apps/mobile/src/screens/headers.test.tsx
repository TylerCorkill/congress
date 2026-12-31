import type { ReactNode } from 'react';
import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { ScreenScroll } from './kit';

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

afterEach(() => {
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
});
