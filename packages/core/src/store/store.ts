import { combineReducers, configureStore, isRejectedWithValue, type Middleware } from '@reduxjs/toolkit';
import { congressApi } from '@congress/api/generated';
import type { LoadEndpoint, Track } from '../analytics';
import { senateApi } from './senateApi';
import config, { fetchedAt, loadFailed, pageChanged, rateLimited, type ConfigState } from './configSlice';

const rootReducer = combineReducers({
  [congressApi.reducerPath]: congressApi.reducer,
  [senateApi.reducerPath]: senateApi.reducer,
  config,
});

type BaseQueryMeta = { request?: Request; response?: Response };

const isEndpoint = (name: unknown): name is LoadEndpoint =>
  typeof name === 'string' && (name in congressApi.endpoints || name in senateApi.endpoints);

// Reads the proxy's headers off every RTK Query response (generated hooks, useAsync's
// dispatch(initiate()) and the Senate endpoints alike): X-Fetched-At / X-Cache-TTL for the
// "Fetched N minutes ago" lines, and a 429's Retry-After for the rate-limit banner. From
// the same place it sends the `rate-limit` and `load-error` usage events
// (@congress/core/analytics), the latter once per endpoint and status until pageChanged().
function responseMeta(track?: Track): Middleware<object, { config: ConfigState }> {
  const reported = new Set<string>();
  return (api) => (next) => (action) => {
    const result = next(action);
    if (pageChanged.match(action)) reported.clear();
    if (loadFailed.match(action)) {
      const { endpoint, status } = action.payload;
      const key = `${endpoint} ${status}`;
      if (!reported.has(key)) {
        reported.add(key);
        track?.('load-error', { endpoint, status });
      }
    }
    const meta = (action as { meta?: { baseQueryMeta?: BaseQueryMeta } }).meta?.baseQueryMeta;
    const res = meta?.response;
    if (res && meta?.request) {
      if (res.status === 429) {
        const until = api.getState().config.rateLimitedUntil;
        if (!until || until <= Date.now()) track?.('rate-limit');
        const wait = Number(res.headers.get('Retry-After'));
        api.dispatch(rateLimited(Date.now() + (Number.isFinite(wait) && wait > 0 ? wait * 1000 : 60 * 60 * 1000)));
      } else {
        const at = Number(res.headers.get('X-Fetched-At'));
        if (res.ok && at > 0) {
          const path = new URL(meta.request.url).pathname;
          api.dispatch(fetchedAt({ path, at, ttl: Number(res.headers.get('X-Cache-TTL')) || 0 }));
        }
      }
    }
    // Rejected with a value: the request failed (cancelled and skipped ones have none).
    // With no response there was no answer; an unreadable reply keeps its HTTP status.
    if (isRejectedWithValue(action) && res?.status !== 429) {
      const endpoint = (action.meta.arg as { endpointName?: unknown } | undefined)?.endpointName;
      if (isEndpoint(endpoint)) api.dispatch(loadFailed({ endpoint, status: res?.status ?? 'network' }));
    }
    return result;
  };
}

// One store per app session: apps/web/app/providers.tsx makes it on the web, the native
// app at its root. Without `track` (the native app) no usage events are sent.
export function makeStore(preloaded: { config: ConfigState }, track?: Track) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: { config: { rateLimitedUntil: null, lastFetchedAt: null, fetched: {}, ...preloaded.config } },
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }).concat(congressApi.middleware, senateApi.middleware, responseMeta(track)),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];
