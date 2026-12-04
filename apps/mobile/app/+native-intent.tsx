import { hrefFromLink } from '@congress/core/legacy';
import { deepLinkHref, openDeepLink } from '../src/navigation';

// Incoming links carry the web's paths: congress://bill/119/hr/1, and
// https://<web app>/bill/119/hr/1 through universal links / App Links (app.config.ts,
// APP_LINK_DOMAIN). Old hash links (https://<web app>/#/bill/119/hr/1) and the web's
// redirects (/watchlist, /browse/house-votes) map as on the web (@congress/core/legacy).
// Each opens in the tab of its section (src/navigation.tsx tabOf()), with that tab's list
// beneath it so Back returns to the list:
//
// - cold start (initial): the returned router path becomes the initial state, which
//   Expo Router seeds with each navigator's anchor (unstable_settings in the tab stack);
// - while running: Expo Router would dispatch the path without anchors (the detail alone
//   in its tab: no Back, and Android's back key does nothing), so navigate here with
//   withAnchor and return null (Expo Router then does nothing more).
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  // Development launch URLs (expo run:* opens congress://?__expo_url=...): Expo's, not a page.
  if (path.includes('__expo_url=') || path.includes('expo-development-client')) return path;
  // Already a router path (/(tabs)/...): keep it.
  if (path.startsWith('/(')) return path;
  const href = hrefFromLink(path);
  if (href === null) return path; // not ours: leave it to Expo Router
  if (initial) return deepLinkHref(href);
  openDeepLink(href);
  return null;
}
