import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Provider } from 'react-redux';
import { DarkTheme, DefaultTheme, SplashScreen, ThemeProvider, type Theme as NavTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import { fetchServerConfig } from '@congress/api/base';
import { Button, Notice } from '@congress/ui';
import { Text } from '@congress/ui/native';
import { makeStore, type AppStore } from '@congress/core/store';
import { ChartTipLayer } from './charts/tip';
import { API_ORIGIN } from './config';
import { useAppFonts } from './fonts';
import { ExpoNavigatorProvider } from './navigation';
import { face, useTheme, type Theme } from './theme';
import { useSideInsets } from './insets';

// Everything above the routes (app/_layout.tsx): fonts, the server's config, the Redux
// store, the Navigator for @congress/core's view-models, and the theme (navigation colours,
// status bar, Android navigation bar, root background), all following the system scheme.
// The splash screen stays up until the fonts and /api/config are in.

void SplashScreen.preventAutoHideAsync();

type Boot = { store: AppStore } | { error: string };
const CONFIG_TIMEOUT_MS = 10_000;

// /api/config tells the app whether the server is on the DEMO_KEY (state.config.demoKey:
// skip per-item lookups), like the web layout's server-side seed. One store per launch.
function useBoot(): [Boot | null, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [boot, setBoot] = useState<{ attempt: number; value: Boot } | null>(null);
  useEffect(() => {
    if (!API_ORIGIN) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CONFIG_TIMEOUT_MS);
    fetchServerConfig({ signal: ctrl.signal }).then(
      (config) => setBoot({ attempt, value: { store: makeStore({ config }) } }),
      (e: unknown) => {
        const error = ctrl.signal.aborted ? `No answer from ${API_ORIGIN}/api/config in ${CONFIG_TIMEOUT_MS / 1000} s.` : e instanceof Error ? e.message : String(e);
        setBoot({ attempt, value: { error } });
      },
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [attempt]);
  if (!API_ORIGIN) return [{ error: 'No API origin: set EXPO_PUBLIC_API_ORIGIN for this build.' }, () => {}];
  return [boot && boot.attempt === attempt ? boot.value : null, () => setAttempt((a) => a + 1)];
}

function navTheme(t: Theme): NavTheme {
  const base = t.scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: t.scheme === 'dark',
    colors: { primary: t.colors.accent, background: t.colors.bg, card: t.colors.surface, text: t.colors.text, border: t.colors.border, notification: t.colors.danger },
    fonts: {
      regular: { fontFamily: face('sans', 400).fontFamily!, fontWeight: 'normal' },
      medium: { fontFamily: face('sans', 500).fontFamily!, fontWeight: 'normal' },
      bold: { fontFamily: face('sans', 600).fontFamily!, fontWeight: 'normal' },
      heavy: { fontFamily: face('sans', 700).fontFamily!, fontWeight: 'normal' },
    },
  };
}

function Unreachable({ error, onRetry }: { error: string; onRetry: () => void }) {
  const t = useTheme();
  const sides = useSideInsets();
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: 16, paddingVertical: 24, paddingLeft: 24 + sides.paddingLeft, paddingRight: 24 + sides.paddingRight, backgroundColor: t.colors.bg }}>
      <Text token="title" family="serif" accessibilityRole="header">
        Can’t reach the server
      </Text>
      <Text tone="muted">
        The app reads congress.gov through the web app’s API at {API_ORIGIN || '(not set)'}. Start it with `npm run dev`, or point EXPO_PUBLIC_API_ORIGIN at
        one that is running.
      </Text>
      <Notice tone="danger">{error}</Notice>
      <Button variant="primary" onPress={onRetry}>
        Try again
      </Button>
    </View>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  const t = useTheme();
  const [fontsLoaded, fontError] = useAppFonts();
  const [boot, retry] = useBoot();
  const fontsReady = fontsLoaded || !!fontError;
  const theme = useMemo(() => navTheme(t), [t]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(t.colors.bg);
  }, [t]);
  const ready = fontsReady && boot !== null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Under the splash screen at launch; on a retry, still text (the design has no motion).
  if (!fontsReady) return null;
  // Screens without a header draw on the page colour: dark status-bar content in Marble.
  const onPage = t.scheme === 'dark' ? 'light' : 'dark';
  if (!boot)
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.bg }}>
        <StatusBar style={onPage} />
        <Text tone="muted">Connecting</Text>
      </View>
    );
  return (
    <ThemeProvider value={theme}>
      {/* Headers are the web's dark masthead in both schemes: light status-bar content.
          "Can't reach the server" has no header. */}
      <StatusBar style={'store' in boot ? 'light' : onPage} />
      <NavigationBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      {'store' in boot ? (
        <Provider store={boot.store}>
          <ExpoNavigatorProvider>
            {/* Charts' tap-to-inspect tips draw above every screen (src/charts/tip.tsx). */}
            <ChartTipLayer>{children}</ChartTipLayer>
          </ExpoNavigatorProvider>
        </Provider>
      ) : (
        <Unreachable error={boot.error} onRetry={retry} />
      )}
    </ThemeProvider>
  );
}
