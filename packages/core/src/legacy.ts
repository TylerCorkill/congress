// Old links, mapped to today's paths. Shared by the web (components/LegacyHashRedirect.tsx)
// and the native app's deep-link handler (apps/mobile/app/+native-intent.tsx), so a link
// opens the same page in both.

/**
 * The old app used hash routes (#/bill/119/hr/1, #/bills?congress=118). Returns the path
 * a hash like that names (with its query), or null when the hash isn't one.
 */
export function legacyHashTarget(hash: string): string | null {
  const m = hash.match(/^#\/([^?]*)(\?.*)?$/);
  if (!m) return null;
  const path = m[1].replace(/\/+$/, '');
  const target = path === '' || path === 'bills' || path === 'watchlist' ? '/' : `/${path}`;
  return target + (m[2] || '');
}

/** Splits an href into its path (always starting with /) and its query ('' or '?...'), dropping any hash. */
export function splitHref(href: string): { path: string; query: string } {
  const i = href.search(/[?#]/);
  const path = (i < 0 ? href : href.slice(0, i)) || '/';
  const query = i < 0 ? '' : href.slice(i).replace(/#.*$/, '');
  return { path: path.startsWith('/') ? path : `/${path}`, query };
}

/**
 * The web app's permanent redirects (apps/web/next.config.ts `redirects()`), for a path
 * with its query: /watchlist → /, /browse/house-votes → /votes?chamber=house. Also drops
 * a trailing slash. Keep in step with next.config.ts.
 */
export function redirectedHref(href: string): string {
  const { path, query } = splitHref(href);
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path;
  if (p === '/watchlist') return '/';
  if (p === '/browse/house-votes') {
    const params = new URLSearchParams(query);
    params.set('chamber', 'house');
    return `/votes?${params}`;
  }
  return p + query;
}

/**
 * The in-app href a link to the website names: `https://host/bill/119/hr/1?x=1`,
 * `congress://bill/119/hr/1`, `/bill/...`, or any of them carrying an old `#/...` hash.
 * Returns the redirected web path with its query, or null when the URL isn't one
 * (another scheme, or nothing after the host).
 */
export function hrefFromLink(url: string, scheme = 'congress'): string | null {
  let rest: string;
  const custom = `${scheme}:`;
  if (url.startsWith(custom)) rest = url.slice(custom.length).replace(/^\/*/, '/');
  else if (/^https?:\/\//i.test(url)) rest = url.replace(/^https?:\/\/[^/?#]*/i, '') || '/';
  else if (url.startsWith('/')) rest = url;
  else return null;
  const h = rest.indexOf('#');
  if (h >= 0) {
    const legacy = legacyHashTarget(rest.slice(h));
    if (legacy) return redirectedHref(legacy);
    rest = rest.slice(0, h);
  }
  return redirectedHref(rest || '/');
}
