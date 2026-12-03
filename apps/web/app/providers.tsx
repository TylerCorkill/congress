'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-aria-components';
import { makeStore } from '@congress/core/store';
import type { ConfigState } from '@congress/core/store';

export function Providers({ config, children }: { config: ConfigState; children: React.ReactNode }) {
  const [store] = useState(() => makeStore({ config }));
  // @congress/ui links (LinkButton, Pagination) navigate client-side through Next's router.
  const router = useRouter();
  return (
    <Provider store={store}>
      <RouterProvider navigate={(href, opts) => router.push(href, opts)}>{children}</RouterProvider>
    </Provider>
  );
}
