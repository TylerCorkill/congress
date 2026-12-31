'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-aria-components';
import { TrackProvider, type Track } from '@congress/core/analytics';
import { NavigatorProvider, type Navigator } from '@congress/core/nav';
import { makeStore, pageChanged, useAppDispatch, type ConfigState } from '@congress/core/store';
import { Analytics } from '@/components/Analytics';
import { createTracker, type AnalyticsSettings } from '@/lib/analytics';

const ignore: Track = () => {};

// Tells the store about a new page (the path without its query), for its once-per-page
// events. It goes before the pages, so its effect runs ahead of theirs.
function PageChanges() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(pageChanged());
  }, [pathname, dispatch]);
  return null;
}

export function Providers({ config, analytics, children }: { config: ConfigState; analytics?: AnalyticsSettings; children: React.ReactNode }) {
  // Made before the store, so the store can be given `track` too.
  const [umami] = useState(() => (analytics ? { ...analytics, tracker: createTracker() } : undefined));
  const track = umami?.tracker.track ?? ignore;
  const [store] = useState(() => makeStore({ config }, umami?.tracker.track));
  // @congress/ui links (LinkButton, Pagination) and the @congress/core view-models
  // navigate client-side through Next's router.
  const router = useRouter();
  const navigator = useMemo<Navigator>(() => ({ push: (href, opts) => router.push(href, opts), replace: (href, opts) => router.replace(href, opts) }), [router]);
  return (
    <TrackProvider track={track}>
      <Provider store={store}>
        <PageChanges />
        <NavigatorProvider navigator={navigator}>
          <RouterProvider navigate={(href, opts) => router.push(href, opts)}>{children}</RouterProvider>
        </NavigatorProvider>
      </Provider>
      {umami && <Analytics websiteId={umami.websiteId} scriptUrl={umami.scriptUrl} tracker={umami.tracker} />}
    </TrackProvider>
  );
}
