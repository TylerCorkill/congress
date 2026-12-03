'use client';

import { createContext, createElement, useContext, type ReactNode } from 'react';

// Navigation for view-models, injected by each app so core never imports a router.
//
// - Hrefs are the web app's paths (/bill/119/hr/1, /members?state=OR): every route takes
//   the same path on the web and native (Expo Router mirrors apps/web/app), and routes.ts
//   builds them, so a view-model's href works on both.
// - The current params are not here: each screen parses its route params with the view's
//   parse*Params() (a Next page's searchParams and Expo Router's useLocalSearchParams()
//   are the same Record<string, string | string[]> shape) and passes them to the hook.
//   Views remount on navigation (they're keyed on their params), so the hook never has
//   to watch the URL.
//
// Web: apps/web/app/providers.tsx wraps the app in a NavigatorProvider backed by
// next/navigation's useRouter(). Native: an Expo Router implementation (router.push).

export type NavigateOptions = {
  /** Web: scroll to the top after navigating (default true). Native may ignore it. */
  scroll?: boolean;
};

export type Navigator = {
  /** Go to href, adding a history entry. */
  push(href: string, opts?: NavigateOptions): void;
  /** Go to href in place of the current entry (Back skips it). */
  replace(href: string, opts?: NavigateOptions): void;
};

const NavigatorContext = createContext<Navigator | null>(null);

export function NavigatorProvider({ navigator, children }: { navigator: Navigator; children?: ReactNode }) {
  return createElement(NavigatorContext, { value: navigator }, children);
}

export function useNavigator(): Navigator {
  const nav = useContext(NavigatorContext);
  if (!nav) throw new Error('useNavigator() needs a <NavigatorProvider> (apps/web/app/providers.tsx on the web).');
  return nav;
}
