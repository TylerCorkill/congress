import { describe, expect, jest, test } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { colors, type } from '@congress/ui/tokens';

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
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

// The header both layouts must hand their screens, from the generated tokens (phone width).
const header = (scheme: 'light' | 'dark') => ({
  headerStyle: { backgroundColor: colors[scheme].masthead },
  headerTintColor: colors[scheme].onMasthead,
  headerTitleStyle: { fontFamily: 'LibreCaslonText_400Regular', fontSize: type.phone.item.fontSize, color: colors[scheme].onMasthead },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  statusBarStyle: 'light',
  headerUserInterfaceStyle: 'dark',
  contentStyle: { backgroundColor: colors[scheme].bg },
});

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
    // The bar's own look is useTabBarOptions() (tabBar.test.tsx draws it).
    const options = seen.tabs.at(-1)!.screenOptions as Props;
    expect(options).toMatchObject({ tabBarStyle: { backgroundColor: colors.light.surface }, tabBarActiveTintColor: colors.light.accent });
    expect([options.tabBarLabel, options.tabBarButton]).toEqual([expect.any(Function), expect.any(Function)]);
    expect(seen.screens.map((s) => s.name)).toEqual(['(bills)', '(members)', '(votes)', '(browse)', '(search)']);
    expect(seen.screens.map((s) => (s.options as Props).title)).toEqual(['Bills', 'Members', 'Votes', 'Browse', 'Search']);
    const first = seen.screens[0].options as { tabBarAccessibilityLabel: string; tabBarIcon: (a: { color: string; size: number }) => ReactElement };
    expect(first.tabBarAccessibilityLabel).toBe('Bills');
    await render(first.tabBarIcon({ color: '#123456', size: 20 }));
    expect(screen.getByTestId('symbol-view').props).toMatchObject({ tintColor: '#123456', size: 20 });
  });

  test.each(['light', 'dark'] as const)('the tab stack and not-found share the masthead header in %s', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    seen.screens.length = 0;
    await render(<TabStack />);
    await render(<RootLayout />);
    const stack = seen.stack.findLast((p) => typeof (p.screenOptions as Props).headerShown === 'undefined')!;
    expect(stack.screenOptions).toStrictEqual(header(scheme));
    const notFound = seen.screens.findLast((s) => s.name === '+not-found')!;
    expect(notFound.options).toStrictEqual({ headerShown: true, ...header(scheme) });
    jest.mocked(useColorScheme).mockReturnValue('light');
  });

  test('each tab has an anchor', () => {
    expect(Object.keys(unstable_settings)).toEqual(['bills', 'members', 'votes', 'browse', 'search']);
  });
});
