import { describe, expect, test } from '@jest/globals';
import reducer, { fetchedAt, rateLimited } from './configSlice';

const init = reducer(undefined, { type: '@@init' });

test('initial state', () => {
  expect(init).toEqual({ demoKey: false, rateLimitedUntil: null, lastFetchedAt: null, fetched: {} });
});

describe('fetchedAt', () => {
  test('records the path and the newest time', () => {
    let s = reducer(init, fetchedAt({ path: '/a', at: 100, ttl: 60 }));
    expect(s).toMatchObject({ lastFetchedAt: 100, fetched: { '/a': { at: 100, ttl: 60 } } });
    s = reducer(s, fetchedAt({ path: '/b', at: 200, ttl: 30 }));
    expect(s.lastFetchedAt).toBe(200);
    expect(Object.keys(s.fetched ?? {})).toEqual(['/a', '/b']);
  });
  test('an older response keeps the newest time but updates its own path', () => {
    let s = reducer(init, fetchedAt({ path: '/a', at: 200, ttl: 60 }));
    s = reducer(s, fetchedAt({ path: '/a', at: 100, ttl: 10 }));
    expect(s.lastFetchedAt).toBe(200);
    expect(s.fetched?.['/a']).toEqual({ at: 100, ttl: 10 });
  });
  test('works from a state without fetched', () => {
    const s = reducer({ demoKey: true }, fetchedAt({ path: '/a', at: 1, ttl: 1 }));
    expect(s.fetched).toEqual({ '/a': { at: 1, ttl: 1 } });
  });
});

test('rateLimited', () => {
  expect(reducer(init, rateLimited(12345)).rateLimitedUntil).toBe(12345);
});
