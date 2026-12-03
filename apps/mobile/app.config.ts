import type { ConfigContext, ExpoConfig } from 'expo/config';
import { colors } from '@congress/ui/tokens';

// The app's Expo config (continuous native generation: ios/ and android/ are generated
// from this by `expo prebuild` / `expo run:*` and are not committed).
//
// EXPO_PUBLIC_API_ORIGIN is the web app (its /api proxy) the app talks to, inlined into
// the bundle at build time (src/config.ts reads it; in development it defaults to the
// Metro host on port 3000). A plain-http origin, or none, means a development setup, so
// the native projects allow cleartext http (iOS ATS exception, Android
// usesCleartextTraffic); an https origin (release builds) keeps both platforms strict.
const apiOrigin = process.env.EXPO_PUBLIC_API_ORIGIN ?? '';
const cleartext = !apiOrigin.startsWith('https://');

// Identity: placeholders until the release issue (#31) settles the store listing.
const BUNDLE_ID = 'io.github.tylercorkill.congress';

const appConfig = ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Congress',
  slug: 'congress-tracker',
  version: '1.0.0',
  scheme: 'congress',
  platforms: ['ios', 'android'],
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: colors.light.bg,
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    infoPlist: cleartext ? { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } } : undefined,
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: colors.light.navy },
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: colors.light.navy,
        dark: { image: './assets/splash-icon.png', backgroundColor: colors.dark.navy },
      },
    ],
    ['expo-build-properties', { android: { usesCleartextTraffic: cleartext } }],
  ],
  experiments: {
    // Route types would need `expo start` to run before `tsc`; hrefs here are the web's
    // paths, built by @congress/core/routes, so they're plain strings anyway.
    typedRoutes: false,
  },
});

export default appConfig;
