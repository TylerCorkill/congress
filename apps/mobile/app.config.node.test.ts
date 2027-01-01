import { afterEach, describe, expect, jest, test } from '@jest/globals';
import type { ExpoConfig } from 'expo/config';
import { colors } from '@congress/ui/tokens';

const ENV = ['EXPO_PUBLIC_API_ORIGIN', 'EXPO_PUBLIC_WEB_ORIGIN', 'EAS_PROJECT_ID'] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** The config the file produces under this environment (fresh module each time). */
function configWith(env: Partial<Record<(typeof ENV)[number], string>>): ExpoConfig {
  for (const k of ENV) delete process.env[k];
  Object.assign(process.env, env);
  let out!: ExpoConfig;
  jest.isolateModules(() => {
     
    const fn = require('./app.config').default as (c: { config: Partial<ExpoConfig> }) => ExpoConfig;
    out = fn({ config: {} });
  });
  return out;
}

const plugin = (c: ExpoConfig, name: string) => c.plugins?.find((p) => (Array.isArray(p) ? p[0] === name : p === name));
const UUID = '12345678-1234-1234-1234-1234567890ab';

describe('app.config', () => {
  test('identity', () => {
    const c = configWith({});
    expect(c).toMatchObject({ name: 'Congress', slug: 'congress-tracker', scheme: 'congress', version: '1.0.0', platforms: ['ios', 'android'] });
    expect(c.ios?.bundleIdentifier).toBe('io.github.tylercorkill.congress');
    expect(c.android?.package).toBe('io.github.tylercorkill.congress');
    expect(c.android?.blockedPermissions).toContain('android.permission.SYSTEM_ALERT_WINDOW');
    expect(c.runtimeVersion).toEqual({ policy: 'fingerprint' });
    expect(c.experiments?.typedRoutes).toBe(false);
  });

  test('the app icon, and the Android adaptive icon on the masthead colour', () => {
    const c = configWith({});
    expect(c.icon).toBe('./assets/icon.png');
    expect(c.android?.adaptiveIcon).toEqual({ foregroundImage: './assets/adaptive-icon.png', backgroundColor: colors.light.masthead });
  });

  test('the splash: the wordmark on the masthead colour of each theme', () => {
    expect(plugin(configWith({}), 'expo-splash-screen')).toEqual([
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: colors.light.masthead,
        dark: { image: './assets/splash-icon.png', backgroundColor: colors.dark.masthead },
      },
    ]);
  });

  test('no origin: cleartext allowed, no links, updates off', () => {
    const c = configWith({});
    expect(c.ios?.infoPlist?.NSAppTransportSecurity).toEqual({ NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true });
    expect(plugin(c, 'expo-build-properties')).toEqual(['expo-build-properties', { android: { usesCleartextTraffic: true } }]);
    expect(c.ios?.associatedDomains).toBeUndefined();
    expect(c.android?.intentFilters).toBeUndefined();
    expect(c.updates).toEqual({ enabled: false });
    expect(c.extra).toBeUndefined();
  });

  test('http origin: still cleartext, and no universal links', () => {
    const c = configWith({ EXPO_PUBLIC_API_ORIGIN: 'http://192.168.1.2:3000' });
    expect(c.ios?.infoPlist?.NSAppTransportSecurity).toBeDefined();
    expect(c.ios?.associatedDomains).toBeUndefined();
    expect(c.android?.intentFilters).toBeUndefined();
  });

  test('https origin: strict, universal links and verified App Links on its host', () => {
    const c = configWith({ EXPO_PUBLIC_API_ORIGIN: 'https://congress.example.com/' });
    expect(c.ios?.infoPlist).toEqual({ ITSAppUsesNonExemptEncryption: false });
    expect(plugin(c, 'expo-build-properties')).toEqual(['expo-build-properties', { android: { usesCleartextTraffic: false } }]);
    expect(c.ios?.associatedDomains).toEqual(['applinks:congress.example.com']);
    const [filter] = c.android?.intentFilters ?? [];
    expect(filter).toMatchObject({ action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'] });
    const data = filter?.data as { scheme: string; host: string; path?: string; pathPrefix?: string }[];
    expect(data[0]).toEqual({ scheme: 'https', host: 'congress.example.com', path: '/' });
    const prefixes = data.slice(1).map((d) => d.pathPrefix);
    expect(prefixes).toEqual([...prefixes].sort());
    expect(prefixes).toEqual(expect.arrayContaining(['/bill', '/member', '/members', '/votes', '/search', '/browse', '/watchlist', '/vote', '/fingerprint']));
    expect(prefixes).not.toContain('/dev');
    expect(prefixes).not.toContain('/');
    expect(prefixes.some((p) => p?.startsWith('/_'))).toBe(false);
  });

  test('the web origin wins over the API origin for links, and may be https while the API is not', () => {
    const c = configWith({ EXPO_PUBLIC_API_ORIGIN: 'http://10.0.2.2:3000', EXPO_PUBLIC_WEB_ORIGIN: 'https://web.example.org' });
    expect(c.ios?.associatedDomains).toEqual(['applinks:web.example.org']);
    expect(c.ios?.infoPlist?.NSAppTransportSecurity).toBeDefined();
  });

  test('a web origin with a path is not a link host', () => {
    const c = configWith({ EXPO_PUBLIC_API_ORIGIN: 'https://api.example.com', EXPO_PUBLIC_WEB_ORIGIN: 'https://web.example.org/app' });
    expect(c.ios?.associatedDomains).toBeUndefined();
    expect(c.android?.intentFilters).toBeUndefined();
  });

  test('a real EAS project ID turns on updates', () => {
    const c = configWith({ EAS_PROJECT_ID: UUID });
    expect(c.updates).toEqual({ url: `https://u.expo.dev/${UUID}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 });
    expect(c.extra).toEqual({ eas: { projectId: UUID } });
  });

  test('the placeholder project ID leaves updates off', () => {
    const c = configWith({ EAS_PROJECT_ID: 'REPLACE_ME' });
    expect(c.updates).toEqual({ enabled: false });
    expect(c.extra).toBeUndefined();
  });
});
