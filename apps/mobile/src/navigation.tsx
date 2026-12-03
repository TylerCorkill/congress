import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { router, usePathname, useSegments } from 'expo-router';
import { NavigatorProvider, type Navigator } from '@congress/core/nav';
import { sectionOf, sectionOfCollection } from '@congress/core/sections';

// Web paths on Expo Router.
//
// The route tree (app/) mirrors apps/web/app: every web path is a route here too, so
// @congress/core's hrefs (billHref, withParams, apiHref, ...) and deep links work as they
// are. The app is five tabs, each a stack, and every route lives in each tab's stack
// (Expo Router's shared routes: app/(tabs)/(bills,members,votes,browse,search)/). So a
// path alone doesn't say which tab shows it; these helpers decide:
//
// - a tab's root list (/, /members, /votes, /browse, /search) opens in its own tab;
// - any other path opens on top of the current tab's stack (a bill opened from a member
//   stays in the Members tab, like following a link on the web);
// - a deep link (no current tab) opens in the tab of its section (sectionOf()).
// - a push with {scroll: false} to the page already shown (the web's filter and paging
//   links) replaces the screen in place instead of stacking a copy.

export const TABS = ['bills', 'members', 'votes', 'browse', 'search'] as const;
export type TabKey = (typeof TABS)[number];

/** Each tab's root path (its stack's first screen). */
export const TAB_ROOT: Record<TabKey, string> = { bills: '/', members: '/members', votes: '/votes', browse: '/browse', search: '/search' };

const isTab = (s: string | undefined): s is TabKey => !!s && (TABS as readonly string[]).includes(s);

export function splitHref(href: string): { path: string; query: string } {
  const i = href.search(/[?#]/);
  const path = (i < 0 ? href : href.slice(0, i)) || '/';
  const query = i < 0 ? '' : href.slice(i).replace(/#.*$/, '');
  return { path: path.startsWith('/') ? path : `/${path}`, query };
}

// The web app's redirects (apps/web/next.config.ts), for old links.
export function normalizeHref(href: string): string {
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

/** The tab whose root is this path, if any. */
export function rootTab(path: string): TabKey | undefined {
  return TABS.find((t) => TAB_ROOT[t] === path);
}

/** The tab a path belongs to by its section (for deep links). */
export function tabOf(path: string): TabKey {
  const root = rootTab(path);
  if (root) return root;
  const segs = path.split('/').filter(Boolean);
  const section = segs[0] === 'browse' && segs[1] ? sectionOfCollection(segs[1]) : sectionOf(path);
  switch (section?.key) {
    case 'bills':
    case 'members':
    case 'votes':
      return section.key;
    default:
      return 'browse';
  }
}

/** An Expo Router href for a web path shown in a tab: /(tabs)/(members)/member/X. */
export function tabHref(tab: TabKey, href: string): string {
  const { path, query } = splitHref(href);
  return `/(tabs)/(${tab})${path === '/' ? '' : path}${query}`;
}

/** The current tab from Expo Router's segments (['(tabs)', '(members)', 'member', '[id]']). */
function tabOfSegments(segments: string[]): TabKey | undefined {
  const g = segments[1]?.replace(/^\((.*)\)$/, '$1');
  return isTab(g) ? g : undefined;
}

/** @congress/core's Navigator over Expo Router, for the view-models (useNavigator()). */
export function ExpoNavigatorProvider({ children }: { children: ReactNode }) {
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const current = useRef<{ tab?: TabKey; pathname: string }>({ pathname });
  useEffect(() => {
    current.current = { tab: tabOfSegments(segments), pathname };
  }, [segments, pathname]);

  const navigator = useMemo<Navigator>(
    () => ({
      push(href, opts) {
        const target = normalizeHref(href);
        const { path } = splitHref(target);
        const { tab, pathname: here } = current.current;
        const own = rootTab(path);
        if (tab && opts?.scroll === false && path === here) router.replace(tabHref(tab, target));
        else if (own && own !== tab) router.navigate(tabHref(own, target));
        else router.push(tabHref(tab ?? tabOf(path), target));
      },
      replace(href) {
        const target = normalizeHref(href);
        router.replace(tabHref(current.current.tab ?? tabOf(splitHref(target).path), target));
      },
    }),
    [],
  );
  return <NavigatorProvider navigator={navigator}>{children}</NavigatorProvider>;
}
