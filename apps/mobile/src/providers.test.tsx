import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Text, useColorScheme } from 'react-native';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SplashScreen } from 'expo-router';
import { fetchServerConfig } from '@congress/api/base';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    DarkTheme: { dark: true, colors: {}, fonts: {} },
    DefaultTheme: { dark: false, colors: {}, fonts: {} },
    SplashScreen: { preventAutoHideAsync: jest.fn(async () => true), hideAsync: jest.fn(async () => true) },
    ThemeProvider: ({ children }: { children: unknown }) => React.createElement(React.Fragment, null, children),
    router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
    usePathname: jest.fn(() => '/'),
    useSegments: jest.fn(() => []),
    useGlobalSearchParams: jest.fn(() => ({})),
  };
});
jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
jest.mock('expo-navigation-bar', () => ({ NavigationBar: jest.fn(() => null) }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn(async () => true) }));
jest.mock('@congress/api/base', () => ({ ...(jest.requireActual('@congress/api/base') as object), fetchServerConfig: jest.fn() }));
jest.mock('./fonts', () => ({ useAppFonts: jest.fn(() => [true, null]) }));
jest.mock('./charts/tip', () => ({ ChartTipLayer: ({ children }: { children: unknown }) => children }));

const fonts = () => require('./fonts') as { useAppFonts: jest.Mock<() => [boolean, Error | null]> };
const configMock = () => require('./config') as { API_ORIGIN: string };

jest.mock('./config', () => ({ API_ORIGIN: 'https://api.example.com' }));

import { AppProviders } from './providers';
import { useAppSelector } from '@congress/core/store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const mockFetch = jest.mocked(fetchServerConfig);
const mockScheme = jest.mocked(useColorScheme);

function Probe() {
  const demo = useAppSelector((s) => s.config.demoKey);
  return <Text>{`demo:${String(demo)}`}</Text>;
}

describe('AppProviders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockScheme.mockReturnValue('light');
    fonts().useAppFonts.mockReturnValue([true, null]);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('seeds the store from /api/config, sets the background and hides the splash', async () => {
    mockFetch.mockResolvedValue({ demoKey: true });
    await render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(await screen.findByText('demo:true')).toBeTruthy();
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenCalled();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  test.each([
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const)('in the %s scheme the Android navigation bar buttons are %s', async (scheme, buttons) => {
    mockScheme.mockReturnValue(scheme);
    mockFetch.mockResolvedValue({ demoKey: false });
    await render(<AppProviders>{null}</AppProviders>);
    await waitFor(() => expect(jest.mocked(NavigationBar)).toHaveBeenCalled());
    expect(jest.mocked(NavigationBar).mock.calls.at(-1)![0]).toMatchObject({ style: buttons });
  });

  test('says it is connecting in still text, with no spinner', async () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    await render(<AppProviders>{null}</AppProviders>);
    expect(screen.getByText('Connecting')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain('ActivityIndicator');
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  // Screens without a header draw on the page colour; every other screen is under the dark header.
  test.each([
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const)('the status bar in the %s scheme: %s on the screens without a header, light in the app', async (scheme, onPage) => {
    const bar = () => jest.mocked(StatusBar).mock.calls.at(-1)![0].style;
    mockScheme.mockReturnValue(scheme);
    mockFetch.mockReturnValueOnce(Promise.reject(new Error('down')));
    await render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(await screen.findByText(/down/)).toBeTruthy();
    expect(bar()).toBe(onPage);
    let answer!: (c: { demoKey: boolean }) => void;
    mockFetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    jest.mocked(StatusBar).mockClear();
    await fireEvent.press(screen.getByText('Try again'));
    expect(screen.getByText('Connecting')).toBeTruthy();
    expect(bar()).toBe(onPage);
    await act(async () => answer({ demoKey: false }));
    expect(await screen.findByText('demo:false')).toBeTruthy();
    expect(bar()).toBe('light');
  });

  test('renders nothing until the fonts are in or failed', async () => {
    mockFetch.mockResolvedValue({ demoKey: false });
    fonts().useAppFonts.mockReturnValue([false, null]);
    const a = await render(<AppProviders>{null}</AppProviders>);
    expect(a.toJSON()).toBeNull();
    await a.unmount();
    fonts().useAppFonts.mockReturnValue([false, new Error('font')]);
    await render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(await screen.findByText('demo:false')).toBeTruthy();
  });

  test('in landscape "Can’t reach the server" keeps clear of the side insets', async () => {
    // the shared mock's hook is already a jest.fn: put its implementation back, mockRestore would drop it
    const insets = jest.mocked(useSafeAreaInsets);
    const portrait = insets.getMockImplementation()!;
    insets.mockReturnValue({ top: 0, bottom: 0, left: 59, right: 48 });
    mockFetch.mockRejectedValueOnce(new Error('connection refused'));
    await render(<AppProviders>{null}</AppProviders>);
    expect((await screen.findByRole('header')).parent).toHaveStyle({ paddingLeft: 83, paddingRight: 72 });
    insets.mockReset().mockImplementation(portrait);
  });

  test('a failed fetch says so, and Try again retries into the app', async () => {
    mockFetch.mockRejectedValueOnce(new Error('connection refused'));
    await render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(await screen.findByText(/connection refused/)).toBeTruthy();
    expect(screen.getByText('Can’t reach the server')).toBeTruthy();
    // the error sits in the Notice's box (surface and border), in line with the page
    expect(screen.getByRole('header').parent).toHaveStyle({ paddingLeft: 24, paddingRight: 24 });
    expect(screen.getByText(/connection refused/).parent!.parent).toHaveStyle({ borderWidth: 1 });
    mockFetch.mockResolvedValueOnce({ demoKey: false });
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('demo:false')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('a non-Error rejection is shown as text', async () => {
    mockFetch.mockRejectedValueOnce('plain failure');
    await render(<AppProviders>{null}</AppProviders>);
    expect(await screen.findByText(/plain failure/)).toBeTruthy();
  });

  test('no answer in 10 s aborts and reports the timeout', async () => {
    jest.useFakeTimers();
    mockFetch.mockImplementation(
      (opts) =>
        new Promise((_, reject) => {
          (opts as { signal: AbortSignal }).signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    await render(<AppProviders>{null}</AppProviders>);
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(await screen.findByText(/No answer from https:\/\/api.example.com\/api\/config in 10 s/)).toBeTruthy();
  });

  test('without an API origin the build says so and does not fetch', async () => {
    const cfg = configMock();
    const saved = cfg.API_ORIGIN;
    cfg.API_ORIGIN = '';
    await render(<AppProviders>{null}</AppProviders>);
    expect(screen.getByText(/No API origin: set EXPO_PUBLIC_API_ORIGIN/)).toBeTruthy();
    expect(screen.getByText(/\(not set\)/)).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Try again'));
    cfg.API_ORIGIN = saved;
  });
});
