'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-aria-components';
import { NavigatorProvider, type Navigator } from '@congress/core/nav';
import { makeStore, type ConfigState } from '@congress/core/store';

export function Providers({ config, children }: { config: ConfigState; children: React.ReactNode }) {
  const [store] = useState(() => makeStore({ config }));
  // @congress/ui links (LinkButton, Pagination) and the @congress/core view-models
  // navigate client-side through Next's router.
  const router = useRouter();
  const navigator = useMemo<Navigator>(() => ({ push: (href, opts) => router.push(href, opts), replace: (href, opts) => router.replace(href, opts) }), [router]);
  return (
    <Provider store={store}>
      <NavigatorProvider navigator={navigator}>
        <RouterProvider navigate={(href, opts) => router.push(href, opts)}>{children}</RouterProvider>
      </NavigatorProvider>
    </Provider>
  );
}
