'use client';

import { useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { makeStore } from '@/store/store';
import { persistWatchlist } from '@/store/persist';
import type { ConfigState } from '@/store/configSlice';

export function Providers({ config, children }: { config: ConfigState; children: React.ReactNode }) {
  const [store] = useState(() => makeStore({ config }));
  // After mount (so server and client render the same markup), load the saved
  // watchlist and keep it saved.
  useEffect(() => persistWatchlist(store), [store]);
  return <Provider store={store}>{children}</Provider>;
}
