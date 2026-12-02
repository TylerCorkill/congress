import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { congressApi } from '@congress/api/generated';
import { stageFromLatest } from '@/lib/status';
import { isBillType, lc } from '@/lib/format';
import type { BillDetail } from '@congress/api/types';

// Tracked bills, kept in this browser (localStorage, see store/persist.ts).
// Each item keeps a snapshot of the bill; a refresh compares a fresh copy with it
// and records what changed, flagging the item unread.

export type Snapshot = {
  title: string;
  sponsor: string;
  latestAction: { actionDate?: string; text?: string } | null;
  stage: string;
  cosponsorCount: number;
  updateDate?: string;
};
export type WatchItem = {
  congress: number;
  type: string; // lowercase bill type
  number: string;
  addedAt: string;
  checkedAt: string;
  current: Snapshot;
  history: { at: string; changes: string[] }[];
  unread: boolean;
};
export type WatchlistState = {
  bills: WatchItem[];
  lastRefresh: string | null;
  refreshing: boolean;
  errors: string[];
  hydrated: boolean;
};

const initialState: WatchlistState = { bills: [], lastRefresh: null, refreshing: false, errors: [], hydrated: false };

export const watchId = (c: unknown, t: unknown, n: unknown) => `${c}-${lc(t)}-${n}`;
const idOf = (b: Pick<WatchItem, 'congress' | 'type' | 'number'>) => watchId(b.congress, b.type, b.number);

export function snapshot(bill: BillDetail): Snapshot {
  return {
    title: bill.title || '',
    sponsor: bill.sponsors?.[0]?.fullName || '',
    latestAction: bill.latestAction || null,
    stage: bill.laws?.length ? 'Law' : stageFromLatest(bill.latestAction),
    cosponsorCount: bill.cosponsors?.count ?? 0,
    updateDate: bill.updateDate,
  };
}

type Ref = { congress: number; type: string; number: string };

function billArg({ congress, type, number }: Ref) {
  const billType = lc(type);
  if (!isBillType(billType)) throw new Error(`Invalid bill type "${type}"`);
  return { congress: Number(congress), billType, billNumber: Number(number) };
}

// Fetch a bill through the generated endpoint. `fresh` skips both RTK Query's
// cache and the proxy's disk cache.
async function loadBill(dispatch: (a: unknown) => unknown, ref: Ref, fresh: boolean) {
  const req = dispatch(congressApi.endpoints.getBill.initiate(billArg(ref), { forceRefetch: fresh, subscribe: false })) as {
    unwrap: () => Promise<{ bill?: BillDetail }>;
  };
  const { bill } = await req.unwrap();
  if (!bill) throw new Error('Bill not found');
  return bill;
}

export const trackBill = createAsyncThunk('watchlist/track', async (ref: Ref, { dispatch }) => {
  const bill = await loadBill(dispatch, ref, false);
  const now = new Date().toISOString();
  return {
    congress: Number(ref.congress),
    type: lc(ref.type),
    number: String(ref.number),
    addedAt: now,
    checkedAt: now,
    current: snapshot(bill),
    history: [],
    unread: false,
  } satisfies WatchItem;
});

// Check every tracked bill for changes since its snapshot.
export const refreshWatchlist = createAsyncThunk(
  'watchlist/refresh',
  async (_: void, { dispatch, getState }) => {
    const { bills } = (getState() as { watchlist: WatchlistState }).watchlist;
    const results: { id: string; current?: Snapshot; changes?: string[]; error?: string }[] = [];
    for (const item of bills) {
      try {
        const next = snapshot(await loadBill(dispatch, item, true));
        const prev = item.current;
        const changes: string[] = [];
        if (prev) {
          const prevAction = `${prev.latestAction?.actionDate}|${prev.latestAction?.text}`;
          const nextAction = `${next.latestAction?.actionDate}|${next.latestAction?.text}`;
          if (prevAction !== nextAction) changes.push(`New action: ${next.latestAction?.text}`);
          if (prev.stage !== next.stage) changes.push(`Stage: ${prev.stage} → ${next.stage}`);
          if (prev.cosponsorCount !== next.cosponsorCount) changes.push(`Cosponsors: ${prev.cosponsorCount} → ${next.cosponsorCount}`);
        }
        results.push({ id: idOf(item), current: next, changes });
      } catch (e) {
        results.push({ id: idOf(item), error: `${idOf(item)}: ${e instanceof Error ? e.message : String(e)}` });
      }
    }
    return { at: new Date().toISOString(), results };
  },
  { condition: (_, { getState }) => !(getState() as { watchlist: WatchlistState }).watchlist.refreshing },
);

const slice = createSlice({
  name: 'watchlist',
  initialState,
  reducers: {
    hydrate(state, action: PayloadAction<{ bills?: WatchItem[]; lastRefresh?: string | null } | null>) {
      state.bills = action.payload?.bills ?? state.bills;
      state.lastRefresh = action.payload?.lastRefresh ?? state.lastRefresh;
      state.hydrated = true;
    },
    untrack(state, action: PayloadAction<string>) {
      state.bills = state.bills.filter((b) => idOf(b) !== action.payload);
    },
    markRead(state, action: PayloadAction<string>) {
      for (const b of state.bills) if (idOf(b) === action.payload) b.unread = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(trackBill.fulfilled, (state, { payload }) => {
        if (!state.bills.some((b) => idOf(b) === idOf(payload))) state.bills.unshift(payload);
      })
      .addCase(refreshWatchlist.pending, (state) => {
        state.refreshing = true;
        state.errors = [];
      })
      .addCase(refreshWatchlist.rejected, (state, { error }) => {
        state.refreshing = false;
        state.errors = [error.message || 'Refresh failed'];
      })
      .addCase(refreshWatchlist.fulfilled, (state, { payload }) => {
        state.refreshing = false;
        state.lastRefresh = payload.at;
        state.errors = payload.results.flatMap((r) => (r.error ? [r.error] : []));
        for (const r of payload.results) {
          const item = state.bills.find((b) => idOf(b) === r.id);
          if (!item || !r.current) continue;
          if (r.changes?.length) {
            item.history = [{ at: payload.at, changes: r.changes }, ...(item.history || [])].slice(0, 50);
            item.unread = true;
          }
          item.current = r.current;
          item.checkedAt = payload.at;
        }
      });
  },
});

export const { hydrate, untrack, markRead } = slice.actions;
export default slice.reducer;
