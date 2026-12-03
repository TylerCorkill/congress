import { combineReducers, configureStore, type Middleware } from '@reduxjs/toolkit';
import { congressApi } from '@congress/api/generated';
import { senateApi } from './senateApi';
import config, { fetchedAt, rateLimited, type ConfigState } from './configSlice';

const rootReducer = combineReducers({
  [congressApi.reducerPath]: congressApi.reducer,
  [senateApi.reducerPath]: senateApi.reducer,
  config,
});

type BaseQueryMeta = { request?: Request; response?: Response };

// Reads the proxy's headers off every RTK Query response (generated hooks, useAsync's
// dispatch(initiate()) and the Senate endpoints alike): X-Fetched-At / X-Cache-TTL for the
// "Fetched N minutes ago" lines, and a 429's Retry-After for the rate-limit banner.
const responseMeta: Middleware = (api) => (next) => (action) => {
  const result = next(action);
  const meta = (action as { meta?: { baseQueryMeta?: BaseQueryMeta } }).meta?.baseQueryMeta;
  const res = meta?.response;
  if (res && meta?.request) {
    if (res.status === 429) {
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
  return result;
};

// One store per app session: apps/web/app/providers.tsx makes it on the web, the native
// app at its root.
export function makeStore(preloaded: { config: ConfigState }) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: { config: { rateLimitedUntil: null, lastFetchedAt: null, fetched: {}, ...preloaded.config } },
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }).concat(congressApi.middleware, senateApi.middleware, responseMeta),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];
