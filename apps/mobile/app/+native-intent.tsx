import { normalizeHref, tabHref, tabOf, splitHref } from '../src/navigation';

// Incoming links (congress://bill/119/hr/1, and https://<web app>/bill/119/hr/1 once
// universal links are set up for the production domain) carry the web's paths: open each
// in the tab of its section, with the web's redirects applied.
const SCHEME = 'congress://';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  // Development launch URLs (expo run:* opens congress://?__expo_url=...): Expo's, not a page.
  if (path.includes('__expo_url=') || path.includes('expo-development-client')) return path;
  let href: string;
  if (path.startsWith(SCHEME)) href = '/' + path.slice(SCHEME.length);
  else if (/^https?:\/\//.test(path)) {
    const url = new URL(path);
    href = url.pathname + url.search;
  } else if (path.startsWith('/')) href = path;
  else return path; // not ours (e.g. a dev-client URL): leave it to Expo Router
  // Already a router path (/(tabs)/...): keep it.
  if (href.startsWith('/(')) return href;
  const target = normalizeHref(href);
  return tabHref(tabOf(splitHref(target).path), target);
}
