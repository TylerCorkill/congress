import { hydrate, refreshWatchlist, type WatchlistState } from './watchlistSlice';
import type { AppStore } from './store';

// Keep the watchlist in localStorage. Storage can be missing or throw (private
// windows, blocked site data), so every access is guarded and the app works without it.
const KEY = 'congress-tracker:watchlist';
const AUTO_REFRESH_MS = 6 * 60 * 60 * 1000;

function read(): Partial<WatchlistState> | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Load saved state, save on every change, and check tracked bills for updates
// when the last check is more than 6 hours old. Returns an unsubscribe function.
export function persistWatchlist(store: AppStore) {
  const saved = read();
  store.dispatch(hydrate(saved ? { bills: saved.bills ?? [], lastRefresh: saved.lastRefresh ?? null } : null));
  let last = store.getState().watchlist;
  const unsubscribe = store.subscribe(() => {
    const wl = store.getState().watchlist;
    if (wl.bills === last.bills && wl.lastRefresh === last.lastRefresh) return;
    last = wl;
    try {
      localStorage.setItem(KEY, JSON.stringify({ bills: wl.bills, lastRefresh: wl.lastRefresh }));
    } catch {
      // Not persisted this time; the in-memory list still works.
    }
  });
  const { bills, lastRefresh } = store.getState().watchlist;
  if (bills.length && (!lastRefresh || Date.now() - Date.parse(lastRefresh) > AUTO_REFRESH_MS)) {
    store.dispatch(refreshWatchlist());
  }
  return unsubscribe;
}
