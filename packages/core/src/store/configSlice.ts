import { createAction, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Events } from '../analytics';

// Server settings the UI needs, seeded by the root layout (app/layout.tsx), plus what the
// API responses say about the data: when it was fetched upstream and whether the key is
// rate limited. Nothing here is persisted.
export type ConfigState = {
  // On the shared DEMO_KEY (~10 requests/hour), skip per-item detail lookups.
  demoKey: boolean;
  // Unix ms until which congress.gov is refusing requests (a 429; Retry-After), or null.
  rateLimitedUntil?: number | null;
  // Newest X-Fetched-At (Unix ms) seen on any response: the footer's "Fetched N minutes ago".
  lastFetchedAt?: number | null;
  // X-Fetched-At and X-Cache-TTL (seconds) by request path (/api/cg/bill/117/hr/3684).
  fetched?: Record<string, { at: number; ttl: number }>;
};

const slice = createSlice({
  name: 'config',
  initialState: { demoKey: false, rateLimitedUntil: null, lastFetchedAt: null, fetched: {} } as ConfigState,
  reducers: {
    fetchedAt(state, { payload }: PayloadAction<{ path: string; at: number; ttl: number }>) {
      state.fetched = { ...state.fetched, [payload.path]: { at: payload.at, ttl: payload.ttl } };
      if (!state.lastFetchedAt || payload.at > state.lastFetchedAt) state.lastFetchedAt = payload.at;
    },
    rateLimited(state, { payload }: PayloadAction<number>) {
      state.rateLimitedUntil = payload;
    },
  },
});

export const { fetchedAt, rateLimited } = slice.actions;
// For the store's usage events (./store.ts); they change no state. pageChanged: a new page,
// so a failure already reported may be reported again. loadFailed: report a failed load
// (the store does for its own requests; dispatch it for loads that bypass the store).
export const pageChanged = createAction('config/pageChanged');
export const loadFailed = createAction<Events['load-error']>('config/loadFailed');
export default slice.reducer;
