import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { congressApi } from '@congress/api/generated';
import { senateApi } from './senateApi';
import watchlist from './watchlistSlice';
import config, { type ConfigState } from './configSlice';

const rootReducer = combineReducers({
  [congressApi.reducerPath]: congressApi.reducer,
  [senateApi.reducerPath]: senateApi.reducer,
  watchlist,
  config,
});

// One store per browser session, made in app/providers.tsx.
export function makeStore(preloaded: { config: ConfigState }) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: preloaded,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }).concat(congressApi.middleware, senateApi.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];
