import { useDispatch, useSelector, useStore } from 'react-redux';
import type { AppDispatch, AppStore, RootState } from './store';

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();
export const useDemoKey = () => useAppSelector((s) => s.config.demoKey);
// Unix ms until which congress.gov refuses requests (429), or null.
export const useRateLimit = () => useAppSelector((s) => s.config.rateLimitedUntil ?? null);
// When the newest response was fetched upstream (Unix ms), or null.
export const useLastFetched = () => useAppSelector((s) => s.config.lastFetchedAt ?? null);
// When an API path (bill/117/hr/3684, or vote/senate/117/1/314 for the Senate routes) was
// fetched upstream and its cache TTL in seconds; undefined until it has loaded.
export const useFetchedAt = (apiPath: string) =>
  useAppSelector((s) => {
    const f = s.config.fetched ?? {};
    return f[`/api/cg/${apiPath}`] ?? f[`/api/${apiPath}`];
  });
