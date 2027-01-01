import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import { colors } from '@congress/ui/tokens';

// The app's Expo config (continuous native generation: ios/ and android/ are generated
// from this by `expo prebuild` / `expo run:*` / EAS Build and are not committed).
//
// Environment (eas.json sets these per build profile; locally the shell or .env.local):
//
// - EXPO_PUBLIC_API_ORIGIN: the web app (its /api proxy) the app talks to, inlined into
//   the bundle (src/config.ts; in development it defaults to the Metro host on port 3000).
//   A plain-http origin, or none, means a development setup, so the native projects allow
//   cleartext http (iOS ATS exception, Android usesCleartextTraffic); an https origin
//   (release builds) keeps both platforms strict.
// - EXPO_PUBLIC_WEB_ORIGIN: the website whose pages the app opens and shares (src/share.tsx),
//   default the API origin (one deployment serves both). When it is https, its host gets
//   universal links (iOS associatedDomains) and verified App Links (Android intent filter
//   with autoVerify): https://<host>/bill/119/hr/1 opens the bill in the app. The web app
//   serves the matching /.well-known files (apps/web/app/.well-known/, from its env).
// - EAS_PROJECT_ID: the EAS project (`eas init` prints it). Turns on EAS Update (OTA).
const apiOrigin = process.env.EXPO_PUBLIC_API_ORIGIN ?? '';
const cleartext = !apiOrigin.startsWith('https://');
const webOrigin = (process.env.EXPO_PUBLIC_WEB_ORIGIN || apiOrigin).replace(/\/+$/, '');
const linkHost = /^https:\/\/[^/]+$/.test(webOrigin) ? new URL(webOrigin).host : undefined;
// Only a real ID counts (eas.json ships a placeholder until `eas init`).
const projectId = /^[0-9a-f-]{36}$/i.test(process.env.EAS_PROJECT_ID ?? '') ? process.env.EAS_PROJECT_ID : undefined;

const BUNDLE_ID = 'io.github.tylercorkill.congress';

// The website's top-level page paths (/bill, /member, /browse, ...): the app's route
// folders, which mirror apps/web/app. App Links claim only these (not /api or /_next).
const ROUTES_DIR = join(__dirname, 'app', '(tabs)', '(bills,members,votes,browse,search)');
const routePrefixes = readdirSync(ROUTES_DIR)
  .map((f) => f.replace(/\.tsx$/, ''))
  .filter((f) => !f.startsWith('_') && f !== 'index' && f !== 'dev')
  .concat('watchlist') // the web's redirect to Bills
  .sort()
  .map((f) => `/${f}`);

const appConfig = ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Congress',
  slug: 'congress-tracker',
  // The store version. Bump it for each store release; EAS manages the build numbers
  // (eas.json appVersionSource: remote, autoIncrement in production).
  version: '1.0.0',
  scheme: 'congress',
  platforms: ['ios', 'android'],
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: colors.light.bg,
  // OTA updates only reach binaries with the same runtime version. The fingerprint policy
  // hashes everything native (dependencies with native code, this config's native output,
  // plugins), so any native change gets a new runtime version without anyone having to
  // remember to bump it; a JS-only change keeps it, and `eas update` reaches those builds.
  runtimeVersion: { policy: 'fingerprint' },
  updates: projectId
    ? { url: `https://u.expo.dev/${projectId}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 }
    : { enabled: false },
  extra: projectId ? { eas: { projectId } } : undefined,
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    associatedDomains: linkHost ? [`applinks:${linkHost}`] : undefined,
    infoPlist: {
      // Uses only HTTPS to Apple's exempt standard (export compliance): no prompt in App Store Connect.
      ITSAppUsesNonExemptEncryption: false,
      ...(cleartext ? { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } } : {}),
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: colors.light.masthead },
    // Expo's template permissions the app doesn't use (it reads no files and draws no
    // overlays; debug builds keep the overlay permission through their own manifest).
    // The release manifest asks only for INTERNET (and VIBRATE, a normal permission).
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
    intentFilters: linkHost
      ? [
          {
            action: 'VIEW',
            autoVerify: true,
            category: ['BROWSABLE', 'DEFAULT'],
            data: [{ scheme: 'https', host: linkHost, path: '/' }, ...routePrefixes.map((pathPrefix) => ({ scheme: 'https', host: linkHost, pathPrefix }))],
          },
        ]
      : undefined,
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: colors.light.masthead,
        dark: { image: './assets/splash-icon.png', backgroundColor: colors.dark.masthead },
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
