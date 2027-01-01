import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router, useGlobalSearchParams, useLocalSearchParams, usePathname, useSegments } from 'expo-router';
import { NavigatorProvider, useNavigator, type Navigator } from '@congress/core/nav';
import { sectionOf, sectionOfCollection } from '@congress/core/sections';
import { redirectedHref, splitHref } from '@congress/core/legacy';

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
// - a push with {scroll: false}, or a replace, to the page already shown (the web's filter,
//   paging and typed-search links) changes that screen's params in place: nothing is stacked
//   and nothing remounts, so a field keeps its focus and Back still leaves the page.

export const TABS = ['bills', 'members', 'votes', 'browse', 'search'] as const;
export type TabKey = (typeof TABS)[number];

/** Each tab's root path (its stack's first screen). */
export const TAB_ROOT: Record<TabKey, string> = { bills: '/', members: '/members', votes: '/votes', browse: '/browse', search: '/search' };

const isTab = (s: string | undefined): s is TabKey => !!s && (TABS as readonly string[]).includes(s);

// Path helpers and the web's redirects (/watchlist, /browse/house-votes) are shared with
// the web app: @congress/core/legacy.
export { splitHref };

/** A web href with the web app's redirects applied (and no trailing slash). */
export const normalizeHref = redirectedHref;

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

/** The Expo Router href a web href opens at as a deep link: in the tab of its section. */
export function deepLinkHref(href: string): string {
  const target = normalizeHref(href);
  const { path, query } = splitHref(target);
  // A search link says so, so that the search screen stays under a record it opens
  // (SearchLinkNavigator).
  return tabHref(tabOf(path), path === '/search' && query ? `${target}&${FROM_LINK}=${++searchLinks}` : target);
}

/**
 * The param deepLinkHref() marks a search link with: a number of its own, so that the same
 * link opened again is a new query. The website doesn't know it.
 */
export const FROM_LINK = 'from';
let searchLinks = 0;

/**
 * Around the search screen. A query that names one record opens it by replacing the search
 * (@congress/core/views/search). After a typed search that leaves the Search screen it was
 * typed on, but a link's search screen is all there is, so the record is pushed on top of
 * it instead. The tab is named: when a link arrives, the Navigator still holds the page
 * that was on screen before it.
 */
export function SearchLinkNavigator({ children }: { children: ReactNode }) {
  const params = useLocalSearchParams();
  // Latched: a new query on a link's screen (the Congress picker) keeps it underneath too.
  const [linked, setLinked] = useState(false);
  if (params[FROM_LINK] && !linked) setLinked(true);
  return linked ? <KeptUnder>{children}</KeptUnder> : children;
}

const Kept = createContext(false);
/** Whether this search screen stays under the record it opens, so is seen again on Back. */
export const useKeptUnder = () => useContext(Kept);

function KeptUnder({ children }: { children: ReactNode }) {
  const navigator = useNavigator();
  const own = useMemo<Navigator>(() => ({ push: navigator.push, replace: (href) => router.push(tabHref('search', normalizeHref(href))) }), [navigator]);
  return (
    <Kept value>
      <NavigatorProvider navigator={own}>{children}</NavigatorProvider>
    </Kept>
  );
}

/**
 * Opens a web href as a deep link while the app is running: in the tab of its section,
 * with that tab's root list beneath it (withAnchor), so Back (and Android's back key)
 * returns to the list. app/+native-intent.tsx calls this for links that arrive while the
 * app is open; a cold start gets the same stack from Expo Router's initial state.
 */
export function openDeepLink(href: string): void {
  router.navigate(deepLinkHref(href), { withAnchor: true });
}

/** The current tab from Expo Router's segments (['(tabs)', '(members)', 'member', '[id]']). */
function tabOfSegments(segments: string[]): TabKey | undefined {
  const g = segments[1]?.replace(/^\((.*)\)$/, '$1');
  return isTab(g) ? g : undefined;
}

// A link may spell a type or a member ID in the other case (/bill/119/HR/1): the same page.
const samePage = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Gives the focused screen the query of `href`. setParams merges, so the old keys are
// cleared first (undefined reads as absent everywhere params are parsed).
function setQuery(href: string, old: string[]) {
  const cleared = Object.fromEntries(old.map((k) => [k, undefined]));
  router.setParams({ ...cleared, ...Object.fromEntries(new URLSearchParams(splitHref(href).query)) });
}

/** @congress/core's Navigator over Expo Router, for the view-models (useNavigator()). */
export function ExpoNavigatorProvider({ children }: { children: ReactNode }) {
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const current = useRef<{ tab?: TabKey; pathname: string; query: string[] }>({ pathname, query: [] });
  useEffect(() => {
    // The screen's params less the path's own ([id]): what a new query replaces.
    const query = Object.keys(params).filter((k) => !segments.includes(`[${k}]`));
    current.current = { tab: tabOfSegments(segments), pathname, query };
  }, [segments, pathname, params]);

  const navigator = useMemo<Navigator>(
    () => ({
      push(href, opts) {
        const target = normalizeHref(href);
        const { path } = splitHref(target);
        const { tab, pathname: here } = current.current;
        const own = rootTab(path);
        if (opts?.scroll === false && samePage(path, here)) setQuery(target, current.current.query);
        else if (own && own !== tab) router.navigate(tabHref(own, target));
        else router.push(tabHref(tab ?? tabOf(path), target));
      },
      replace(href, opts) {
        const target = normalizeHref(href);
        const { path } = splitHref(target);
        const { tab, pathname: here, query } = current.current;
        if (samePage(path, here)) setQuery(target, query);
        // A typed search that comes due after another page has opened must not replace that page.
        else if (opts?.scroll !== false) router.replace(tabHref(tab ?? tabOf(path), target));
      },
    }),
    [],
  );
  return <NavigatorProvider navigator={navigator}>{children}</NavigatorProvider>;
}
