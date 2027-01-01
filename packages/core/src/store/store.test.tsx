import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { createAsyncThunk } from '@reduxjs/toolkit';
import { congressApi } from '@congress/api/generated';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billEnvelope } from '@congress/test-utils/fixtures/bills';
import { rollCall, senateVoteList } from '@congress/test-utils/fixtures/senate';
import type { Track } from '../analytics';
import { loadFailed, makeStore, pageChanged, senateApi, useDemoKey, useFetchedAt, useGetSenateVoteListQuery, useGetSenateVoteQuery, useLastFetched, useRateLimit } from './index';

let stub: FetchStub;
afterEach(() => {
  stub.restore();
  jest.useRealTimers();
});

const bill = { congress: 119, billType: 'hr' as const, billNumber: 1 };
const run = (store: ReturnType<typeof makeStore>) => store.dispatch(congressApi.endpoints.getBill.initiate(bill, { forceRefetch: true, subscribe: false }));
const fakeNow = () => jest.useFakeTimers({ now: 1_000_000, doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });

describe('responseMeta', () => {
  test('records X-Fetched-At and the TTL of an ok response', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(), headers: { 'X-Fetched-At': '1700000000000', 'X-Cache-TTL': '60' } } });
    const store = makeStore({ config: { demoKey: false } });
    await run(store);
    expect(store.getState().config.fetched?.['/api/cg/bill/119/hr/1']).toEqual({ at: 1700000000000, ttl: 60 });
    expect(store.getState().config.lastFetchedAt).toBe(1700000000000);
  });

  test('a missing X-Cache-TTL is 0; a missing X-Fetched-At records nothing', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(), headers: { 'X-Fetched-At': '5' } } });
    const store = makeStore({ config: { demoKey: false } });
    await run(store);
    expect(store.getState().config.fetched?.['/api/cg/bill/119/hr/1']).toEqual({ at: 5, ttl: 0 });
    stub.restore();
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    const store2 = makeStore({ config: { demoKey: false } });
    await run(store2);
    expect(store2.getState().config.lastFetchedAt).toBeNull();
  });

  test('a 429 sets rateLimitedUntil from a valid Retry-After', async () => {
    fakeNow();
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 429, headers: { 'Retry-After': '30' }, body: { error: 'slow down' } } });
    const store = makeStore({ config: { demoKey: false } });
    await run(store);
    expect(store.getState().config.rateLimitedUntil).toBe(1_030_000);
  });

  test.each([[undefined], ['abc'], ['0'], ['-5']])('a 429 with Retry-After %s waits an hour', async (ra) => {
    fakeNow();
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 429, headers: ra === undefined ? {} : { 'Retry-After': ra }, body: { error: 'x' } } });
    const store = makeStore({ config: { demoKey: false } });
    await run(store);
    expect(store.getState().config.rateLimitedUntil).toBe(1_000_000 + 3_600_000);
  });

  test('other errors leave the config alone', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 500, headers: { 'X-Fetched-At': '9' }, body: { error: 'boom' } } });
    const store = makeStore({ config: { demoKey: false } });
    const r = await run(store);
    expect(r.error).toBeDefined();
    expect(store.getState().config.rateLimitedUntil).toBeNull();
    expect(store.getState().config.lastFetchedAt).toBeNull();
  });

  test('actions without meta pass through', () => {
    stub = stubFetch();
    const store = makeStore({ config: { demoKey: true } });
    store.dispatch({ type: 'unrelated' });
    expect(store.getState().config.demoKey).toBe(true);
  });
});

describe('usage events', () => {
  const tracked = () => {
    const track = jest.fn<Track>();
    return { track, store: makeStore({ config: { demoKey: false } }, track) };
  };
  const getBill = (store: ReturnType<typeof makeStore>, billNumber = 1) =>
    store.dispatch(congressApi.endpoints.getBill.initiate({ ...bill, billNumber }, { forceRefetch: true, subscribe: false }));

  test('a 404 sends the endpoint and status, never the record; another endpoint sends its own', async () => {
    stub = stubFetch({});
    const { track, store } = tracked();
    await getBill(store, 4321);
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'getBill', status: 404 }]]);
    await store.dispatch(senateApi.endpoints.getSenateVote.initiate({ congress: 119, session: 1, roll: 5 }, { subscribe: false }));
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith('load-error', { endpoint: 'getSenateVote', status: 404 });
  });

  test('once per endpoint and status until the page changes', async () => {
    stub = stubFetch({});
    const { track, store } = tracked();
    await Promise.all(Array.from({ length: 20 }, (_, i) => getBill(store, i + 1)));
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'getBill', status: 404 }]]);
    stub.set({ '/api/cg/bill/119/hr/99': { status: 500, body: { error: 'boom' } } });
    await getBill(store, 99);
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith('load-error', { endpoint: 'getBill', status: 500 });
    store.dispatch(pageChanged());
    await getBill(store, 2);
    expect(track).toHaveBeenCalledTimes(3);
    expect(track).toHaveBeenLastCalledWith('load-error', { endpoint: 'getBill', status: 404 });
  });

  test('a network failure sends network', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { error: new TypeError('offline') } });
    const { track, store } = tracked();
    await getBill(store);
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'getBill', status: 'network' }]]);
  });

  test.each([502, 200])('an unreadable reply with status %i sends that status', async (status) => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status, text: '<html>not json</html>', headers: { 'Content-Type': 'text/html' } } });
    const { track, store } = tracked();
    const r = await getBill(store);
    expect(r.error).toMatchObject({ status: 'PARSING_ERROR' });
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'getBill', status }]]);
  });

  test('a cancelled or skipped request sends nothing', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    const release = stub.hold();
    const { track, store } = tracked();
    const first = getBill(store);
    const skipped = store.dispatch(congressApi.endpoints.getBill.initiate(bill, { subscribe: false }));
    first.abort();
    release();
    await Promise.all([first, skipped]);
    expect(track).not.toHaveBeenCalled();
  });

  test('a rejection that is not an API request sends nothing', async () => {
    stub = stubFetch();
    const { track, store } = tracked();
    const other = createAsyncThunk('other/load', (_, { rejectWithValue }) => rejectWithValue('no'));
    await store.dispatch(other());
    expect(track).not.toHaveBeenCalled();
  });

  test('one rate-limit per limited period, and no load-error', async () => {
    fakeNow();
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 429, headers: { 'Retry-After': '30' }, body: { error: 'x' } } });
    const { track, store } = tracked();
    await getBill(store);
    jest.setSystemTime(1_010_000);
    await getBill(store);
    expect(track.mock.calls).toEqual([['rate-limit']]);
    // The later 429 still moves the banner's time.
    expect(store.getState().config.rateLimitedUntil).toBe(1_040_000);
    jest.setSystemTime(1_040_000);
    await getBill(store);
    expect(track.mock.calls).toEqual([['rate-limit'], ['rate-limit']]);
  });

  test('loadFailed follows the once-per-page rule, and does nothing without a tracker', () => {
    stub = stubFetch();
    const { track, store } = tracked();
    const failed = loadFailed({ endpoint: 'fingerprint', status: 429 });
    store.dispatch(failed);
    store.dispatch(failed);
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'fingerprint', status: 429 }]]);
    store.dispatch(pageChanged());
    store.dispatch(failed);
    expect(track).toHaveBeenCalledTimes(2);
    expect(() => makeStore({ config: { demoKey: false } }).dispatch(failed)).not.toThrow();
  });
});

describe('senateApi and hooks', () => {
  test('Senate endpoints hit /api/vote/senate and /api/votes/senate', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/5': { body: rollCall(), headers: { 'X-Fetched-At': '77', 'X-Cache-TTL': '10' } },
      '/api/votes/senate/119/1': { body: senateVoteList() },
    });
    const { result } = renderHookWithStore(() => ({
      a: useGetSenateVoteQuery({ congress: 119, session: 1, roll: 5 }),
      b: useGetSenateVoteListQuery({ congress: 119, session: 1 }),
      fetched: useFetchedAt('vote/senate/119/1/5'),
      none: useFetchedAt('nope'),
      demo: useDemoKey(),
      limit: useRateLimit(),
      last: useLastFetched(),
    }));
    await waitFor(() => expect(result.current.a.isSuccess && result.current.b.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.fetched).toEqual({ at: 77, ttl: 10 }));
    expect(result.current).toMatchObject({ none: undefined, demo: false, limit: null, last: 77 });
  });

  test('useFetchedAt reads /api/cg/ paths', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(), headers: { 'X-Fetched-At': '8' } } });
    const store = makeStore({ config: { demoKey: false } });
    await run(store);
    const { result } = renderHookWithStore(() => useFetchedAt('bill/119/hr/1'), { store });
    expect(result.current).toEqual({ at: 8, ttl: 0 });
  });

  test('hooks tolerate an unset config', () => {
    stub = stubFetch();
    const { result } = renderHookWithStore(
      () => ({ limit: useRateLimit(), last: useLastFetched(), f: useFetchedAt('x') }),
      { config: { demoKey: false, rateLimitedUntil: undefined, lastFetchedAt: undefined, fetched: undefined } },
    );
    expect(result.current).toEqual({ limit: null, last: null, f: undefined });
  });
});
