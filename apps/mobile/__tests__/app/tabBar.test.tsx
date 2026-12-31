import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Platform, StyleSheet, Text, useColorScheme } from 'react-native';
import { colors, type } from '@congress/ui/tokens';

// The tab bar as Expo Router really draws it (not the shared mock), over stand-in screens.
jest.unmock('expo-router');
// A home indicator: every provider (Expo Router adds its own) hands down a bottom inset.
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const mock = require('react-native-safe-area-context/jest/mock').default;
  const initialMetrics = { frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 34 } };
  const SafeAreaProvider = ({ children }: { children: unknown }) => React.createElement(mock.SafeAreaProvider, { initialMetrics }, children);
  return { ...mock, SafeAreaProvider };
});
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import TabsLayout from '../../app/(tabs)/_layout';

const NAMES = ['Bills', 'Members', 'Votes', 'Browse', 'Search'];
const INSET = 34;
const SIZES = {
  'a phone upright': { width: 390, height: 844, position: 'below-icon', bar: 58 },
  'the narrowest phone': { width: 320, height: 568, position: 'below-icon', bar: 58 },
  'a narrow Android phone': { width: 360, height: 640, position: 'below-icon', bar: 58 },
  'a small tablet upright': { width: 744, height: 1133, position: 'below-icon', bar: 58 },
  // The rest keep the built-in heights: 49, and 32 for a phone on its side.
  'a tablet upright': { width: 820, height: 1180, position: 'beside-icon', bar: 49 },
  'a phone on its side': { width: 844, height: 390, position: 'beside-icon', bar: 32 },
} as const;

const page = (name: string) => {
  const Page = () => <Text>{name}</Text>;
  return Page;
};
const stack = () => <Stack screenOptions={{ headerShown: false }} />;

type Node = ReturnType<typeof screen.getByLabelText>;
const style = (node: Node) => StyleSheet.flatten(node.props.style) as Record<string, unknown>;
const all = (node: Node, match: (n: Node) => boolean) => node.queryAll(match as never) as Node[];

async function open(size: keyof typeof SIZES) {
  const { width, height } = SIZES[size];
  Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 } });
  await renderRouter(
    {
      _layout: TabsLayout,
      '(bills)/_layout': stack,
      '(bills)/index': page('bills list'),
      '(members)/_layout': stack,
      '(members)/members': page('members list'),
      '(members)/member/[id]': page('one member'),
      '(votes)/_layout': stack,
      '(votes)/votes': page('votes list'),
      '(browse)/_layout': stack,
      '(browse)/browse': page('hub'),
      '(search)/_layout': stack,
      '(search)/search': page('search box'),
    },
    { initialUrl: '/' },
  );
  // The navigator measures its own frame; say it is the window.
  for (const view of all(screen.container as Node, (n) => typeof n.props.onLayout === 'function'))
    await fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

const tab = (name: string) => screen.getByLabelText(name);
const selected = () => NAMES.map((n) => tab(n).props.accessibilityState?.selected);
const marks = (name: string) => all(tab(name), (n) => n.props.testID === 'tab-mark');
/** The label's box, its sizing copy and the text that shows. */
function label(name: string) {
  const texts = all(tab(name), (n) => n.type === 'Text');
  const [sizer, shown] = texts;
  return { box: sizer.parent as Node, sizer, shown, texts };
}
const tabBar = () => all(screen.container as Node, (n) => n.props.role === 'tablist')[0].parent as Node;
// The router runs on Jest's fake timers (renderRouter), so let a navigation land.
const press = async (name: string) => {
  await fireEvent.press(tab(name));
  await act(async () => jest.runOnlyPendingTimers());
};

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(useColorScheme).mockReturnValue('light');
});

describe('tab bar', () => {
  test.each([
    ['light', 'a phone upright'],
    ['dark', 'a phone upright'],
    ['light', 'a tablet upright'],
    ['dark', 'a tablet upright'],
  ] as const)('only the current tab has the bar and the bold label, in %s on %s', async (scheme, size) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await open(size);
    for (const current of ['Bills', 'Members']) {
      if (current !== 'Bills') await press(current);
      expect(selected()).toEqual(NAMES.map((n) => n === current));
      for (const name of NAMES) {
        const on = name === current;
        const { shown, sizer } = label(name);
        expect(marks(name)).toHaveLength(on ? 1 : 0);
        expect(style(shown)).toMatchObject({
          fontFamily: on ? 'Karla_700Bold' : 'Karla_400Regular',
          fontSize: type[size === 'a phone upright' ? 'phone' : 'tablet'].chart.fontSize,
          color: colors[scheme][on ? 'accent' : 'muted'],
        });
        expect(style(sizer)).toMatchObject({ fontFamily: 'Karla_700Bold', opacity: 0 });
      }
      expect(style(marks(current)[0])).toEqual({ position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: colors[scheme].accent });
    }
  });

  test.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('%s: labels, height, top line and no shadow', async (size) => {
    const { position, bar } = SIZES[size];
    await open(size);
    expect(style(label('Votes').box) ?? {}).toEqual(position === 'beside-icon' ? { marginStart: 5, marginEnd: 12 } : {});
    expect(style(tabBar())).toMatchObject({
      height: bar + INSET,
      paddingBottom: INSET,
      backgroundColor: colors.light.surface,
      borderTopWidth: 1,
      borderTopColor: colors.light.border,
      elevation: 0,
    });
    // Every tab keeps a 44pt touch area under the top line, except in the compact bar.
    if (bar !== 32) expect(bar - 1).toBeGreaterThanOrEqual(44);
  });

  // A fifth of 320pt is 64; the item's own padding would leave "Members" too little of it.
  test.each([
    ['the narrowest phone', 0],
    ['a narrow Android phone', undefined],
    ['a phone upright', undefined],
  ] as const)('%s: the room beside a label', async (size, padding) => {
    await open(size);
    expect(style(tab('Members')).paddingHorizontal).toBe(padding);
  });

  test.each([
    ['ios', false],
    ['android', true],
  ] as const)('text scaling on %s', async (os, scales) => {
    jest.replaceProperty(Platform, 'OS', os);
    await open('a phone upright');
    for (const name of NAMES) {
      for (const text of label(name).texts) {
        expect(text.props).toMatchObject({ allowFontScaling: scales, maxFontSizeMultiplier: 1.2, numberOfLines: 1 });
      }
    }
    // iOS shows the label large on a long press instead.
    expect(tab('Votes').props.accessibilityShowsLargeContentViewer).toBe(true);
    expect(tab('Votes').props.accessibilityLargeContentTitle).toBe('Votes');
  });

  test('a narrow phone keeps the labels at their own size, so "Members" fits', async () => {
    await open('a narrow Android phone');
    expect(label('Members').shown.props.maxFontSizeMultiplier).toBe(1);
  });

  test('icons and labels do not move when the tab changes', async () => {
    await open('a tablet upright');
    const layout = () =>
      NAMES.map((name) => {
        const { box, sizer, shown } = label(name);
        const { fontFamily: _face, color: _color, ...placed } = style(shown);
        return { tab: style(tab(name)).flexDirection, box: style(box), sizer: style(sizer), placed, nodes: all(tab(name), (n) => n.props.testID !== 'tab-mark').length };
      });
    const before = layout();
    await press('Search');
    expect(layout()).toEqual(before);
  });

  test('a tab keeps its stack while another is shown', async () => {
    await open('a phone upright');
    await press('Members');
    await act(async () => router.push('/member/X1'));
    expect(screen.getByText('one member')).toBeTruthy();
    await press('Bills');
    await press('Members');
    expect(screen.getByText('one member')).toBeTruthy();
    expect(screen.queryByText('members list')).toBeNull();
  });
});
