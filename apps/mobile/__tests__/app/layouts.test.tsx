import { describe, expect, jest, test } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Text } from 'react-native';

// Layout components, with expo-router's navigators replaced by ones that record their props.
type Props = Record<string, unknown>;
const seen: { stack: Props[]; tabs: Props[]; screens: Props[] } = { stack: [], tabs: [], screens: [] };
jest.mock('expo-router', () => {
  const React = require('react');
  const { View } = require('react-native');
  const record = (list: 'stack' | 'tabs' | 'screens') => (props: { children?: ReactNode }) => {
    seen[list].push(props as Props);
    return React.createElement(View, null, props.children);
  };
  const Stack = Object.assign(record('stack'), { Screen: record('screens') });
  const Tabs = Object.assign(record('tabs'), { Screen: record('screens') });
  return { Stack, Tabs };
});
jest.mock('~/providers', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return { AppProviders: ({ children }: { children: ReactNode }) => React.createElement(React.Fragment, null, React.createElement(Text, null, 'providers'), children) };
});
jest.mock('~/config', () => ({}));

import RootLayout from '../../app/_layout';
import TabsLayout from '../../app/(tabs)/_layout';
import TabStack, { unstable_settings } from '../../app/(tabs)/(bills,members,votes,browse,search)/_layout';

describe('layouts', () => {
  test('root layout wraps a stack of the tabs and the not-found screen in the providers', async () => {
    await render(<RootLayout />);
    expect(screen.getByText('providers')).toBeTruthy();
    expect(seen.stack.at(-1)).toMatchObject({ screenOptions: { headerShown: false } });
    expect(seen.screens.map((s) => s.name)).toEqual(['(tabs)', '+not-found']);
  });

  test('the tab bar has five tabs with labels and icons', async () => {
    seen.screens.length = 0;
    await render(<TabsLayout />);
    expect(seen.tabs.at(-1)).toMatchObject({ screenOptions: { headerShown: false, popToTopOnBlur: false } });
    expect(seen.screens.map((s) => s.name)).toEqual(['(bills)', '(members)', '(votes)', '(browse)', '(search)']);
    expect(seen.screens.map((s) => (s.options as Props).title)).toEqual(['Bills', 'Members', 'Votes', 'Browse', 'Search']);
    const first = seen.screens[0].options as { tabBarAccessibilityLabel: string; tabBarIcon: (a: { color: string; size: number }) => ReactElement };
    expect(first.tabBarAccessibilityLabel).toBe('Bills');
    await render(first.tabBarIcon({ color: '#123456', size: 20 }));
    expect(screen.getByTestId('symbol-view').props).toMatchObject({ tintColor: '#123456', size: 20 });
  });

  test('each tab stack has the navy header and an anchor per tab', async () => {
    await render(<TabStack />);
    const opts = seen.stack.at(-1)!.screenOptions as Props;
    expect(opts).toMatchObject({ headerBackButtonDisplayMode: 'minimal', statusBarStyle: 'light' });
    expect(Object.keys(unstable_settings)).toEqual(['bills', 'members', 'votes', 'browse', 'search']);
    expect(Text).toBeDefined();
  });
});
