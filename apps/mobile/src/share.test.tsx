import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Platform, Share, useColorScheme } from 'react-native';
import { useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import { StyleSheet } from 'react-native';
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { holdPress } from '@congress/test-utils/fixtures/mobile-helpers';
import { colors } from '@congress/ui/tokens';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

// WEB_ORIGIN is read at import: pin it (and the API origin it falls back to).
jest.mock('./config', () => ({ API_ORIGIN: 'https://api.example.com' }));

import { ShareButton, WEB_ORIGIN, shareHref, useCurrentHref, webUrl } from './share';

const shareSpy = () => jest.spyOn(Share, 'share');

describe('webUrl', () => {
  test('joins the web origin and the path', () => {
    expect(WEB_ORIGIN).toBe('https://api.example.com');
    expect(webUrl('/bill/119/hr/1')).toBe('https://api.example.com/bill/119/hr/1');
    expect(webUrl('members?x=1')).toBe('https://api.example.com/members?x=1');
  });

  test('EXPO_PUBLIC_WEB_ORIGIN overrides', () => {
    const saved = process.env.EXPO_PUBLIC_WEB_ORIGIN;
    process.env.EXPO_PUBLIC_WEB_ORIGIN = 'https://web.example.org/';
    let origin = '';
    jest.isolateModules(() => {
       
      origin = (require('./share') as typeof import('./share')).WEB_ORIGIN;
    });
    if (saved === undefined) delete process.env.EXPO_PUBLIC_WEB_ORIGIN;
    else process.env.EXPO_PUBLIC_WEB_ORIGIN = saved;
    expect(origin).toBe('https://web.example.org');
  });
});

describe('shareHref', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('iOS shares the url', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const spy = shareSpy().mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await expect(shareHref('/bill/1', 'A bill')).resolves.toBe(true);
    expect(spy).toHaveBeenCalledWith({ url: 'https://api.example.com/bill/1', title: 'A bill' }, { subject: 'A bill', dialogTitle: 'A bill' });
  });

  test('Android shares text, with and without a title', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const spy = shareSpy().mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
    await expect(shareHref('/bill/1', 'A bill')).resolves.toBe(false);
    expect(spy).toHaveBeenLastCalledWith({ message: 'A bill\nhttps://api.example.com/bill/1', title: 'A bill' }, expect.anything());
    await shareHref('/bill/1');
    expect(spy).toHaveBeenLastCalledWith({ message: 'https://api.example.com/bill/1', title: undefined }, expect.anything());
  });

  test('a failure resolves false', async () => {
    shareSpy().mockRejectedValue(new Error('no'));
    await expect(shareHref('/x')).resolves.toBe(false);
  });
});

describe('useCurrentHref', () => {
  test('keeps the query, drops path params, handles arrays and undefined', async () => {
    jest.mocked(usePathname).mockReturnValue('/member/X1');
    jest.mocked(useSegments).mockReturnValue(['(tabs)', '(members)', 'member', '[id]', '[...rest]'] as never);
    jest.mocked(useGlobalSearchParams).mockReturnValue({ id: 'X1', rest: 'a', tab: 'cosponsored', multi: ['a', 'b'], gone: undefined } as never);
    const { result } = await renderHook(() => useCurrentHref());
    expect(result.current).toBe('/member/X1?tab=cosponsored&multi=a&multi=b');
  });

  test('no query leaves just the path', async () => {
    jest.mocked(usePathname).mockReturnValue('/votes');
    jest.mocked(useSegments).mockReturnValue(['votes'] as never);
    jest.mocked(useGlobalSearchParams).mockReturnValue({} as never);
    const { result } = await renderHook(() => useCurrentHref());
    expect(result.current).toBe('/votes');
  });
});

describe('ShareButton', () => {
  beforeEach(() => {
    jest.mocked(usePathname).mockReturnValue('/here');
    jest.mocked(useSegments).mockReturnValue([] as never);
    jest.mocked(useGlobalSearchParams).mockReturnValue({} as never);
    jest.replaceProperty(Platform, 'OS', 'ios');
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('shares its href and title when pressed', async () => {
    const spy = shareSpy().mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await render(<ShareButton href="/bill/119/hr/1" title="HR 1" />);
    expect(screen.getByLabelText('Share')).toBeTruthy();
    // 44 both ways, not by hit slop alone: Android clips slop to the header's own box
    expect(screen.getByTestId('share-button')).toHaveStyle({ minWidth: 44, minHeight: 44 });
    await fireEvent.press(screen.getByTestId('share-button'));
    expect(spy).toHaveBeenCalledWith({ url: 'https://api.example.com/bill/119/hr/1', title: 'HR 1' }, expect.anything());
  });

  test('without an href it shares the current route, with a custom testID', async () => {
    const spy = shareSpy().mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await render(<ShareButton testID="mine" />);
    await fireEvent.press(screen.getByTestId('mine'));
    expect(spy).toHaveBeenCalledWith({ url: 'https://api.example.com/here', title: undefined }, expect.anything());
  });

  test.each(['light', 'dark'] as const)('the icon is tinted on-masthead in %s, in a 44pt touch area', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await render(<ShareButton />);
    expect(screen.getByTestId('symbol-view').props).toMatchObject({ tintColor: colors[scheme].onMasthead, size: 22 });
    const button = screen.getByTestId('share-button');
    expect(StyleSheet.flatten(button.props.style).minWidth).toBe(44);
    expect(button.props.hitSlop).toEqual({ top: 11, bottom: 11, left: 11, right: 11 });
    expect(button.props.accessibilityLabel).toBe('Share');
    jest.mocked(useColorScheme).mockReturnValue('light');
  });

  test('the button dims while a finger is on it', async () => {
    await render(<ShareButton testID="dim" />);
    const opacity = () => StyleSheet.flatten(screen.getByTestId('dim').props.style).opacity;
    expect(opacity()).toBe(1);
    await holdPress(fireEvent, screen.getByTestId('dim'));
    expect(opacity()).toBe(0.6);
  });
});
