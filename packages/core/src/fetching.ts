'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Pagination } from '@congress/api/types';

// Walk congress.gov pagination (250 per page, up to maxPages) through a generated
// endpoint: `page(offset, limit)` should dispatch endpoint.initiate(...) and unwrap.
export async function allPages<R extends { pagination?: Pagination }, T>(
  page: (offset: number, limit: number) => Promise<R>,
  pick: (r: R) => T[] | undefined | null,
  { maxPages = 8, signal }: { maxPages?: number; signal?: AbortSignal } = {},
): Promise<T[]> {
  const out: T[] = [];
  for (let p = 0; p < maxPages; p++) {
    if (signal?.aborted) break;
    const data = await page(p * 250, 250);
    out.push(...(pick(data) || []));
    if (!data.pagination?.next) break;
  }
  return out;
}

// Run fn over list, n at a time, until done or aborted. Errors are passed to onError.
export async function pool<T>(list: T[], n: number, fn: (x: T) => Promise<void>, signal?: AbortSignal) {
  const q = [...list];
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (q.length && !signal?.aborted) {
        const x = q.shift() as T;
        try {
          await fn(x);
        } catch {
          // One failed item doesn't stop the others.
        }
      }
    }),
  );
}

// For a load that bypasses the store: a reply's JSON. A refusal throws the server's own
// words, and that or a body that can't be read carries the HTTP status.
export async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
  }
  return res.json().then(
    (body) => body as T,
    (e: unknown) => {
      throw Object.assign(toError(e), { status: res.status });
    },
  );
}

// The status for the `load-error` event: what readJson puts on the error.
export const statusOf = (e: unknown) => (typeof e === 'object' && e !== null && 'status' in e && typeof e.status === 'number' ? e.status : 'network');

export type AsyncState<T> = {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  refreshing?: boolean;
  /** Runs the load again, for a "Try again" beside what failed. */
  retry?: () => void;
};

type Done<T> = { key: string; run: string; data?: T; error?: Error };

// Run an async loader when deps change; a newer run (or unmount) aborts the older
// one, so a stale result never lands. Replaces the old alive() checks.
//
// deps name what is loaded. `refresh` (useRefresh) and `retry` load the same thing again: what
// was loaded stays, with `refreshing` true, until the new result is in, and stays after it if
// that load fails (with the `error` beside it). Neither goes in deps, and nothing is kept when
// deps change, so one page's data can't show on another. The loader is also given what is
// kept, for one that loads in parts and can fail in one of them.
export function useAsync<T>(load: (signal: AbortSignal, kept: T | undefined) => Promise<T>, deps: unknown[], enabled = true, refresh = 0): AsyncState<T> {
  // Results are tagged with the deps they were loaded for; anything else is loading.
  const key = JSON.stringify(deps);
  const [done, setDone] = useState<Done<T> | null>(null);
  const [retries, setRetries] = useState(0);
  const run = `${refresh}.${retries}`;
  const loadRef = useRef(load);
  const doneRef = useRef(done);
  useEffect(() => {
    loadRef.current = load;
    doneRef.current = done;
  });
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const kept = doneRef.current?.key === key ? doneRef.current.data : undefined;
    loadRef.current(ctrl.signal, kept).then(
      (data) => !ctrl.signal.aborted && setDone({ key, run, data }),
      (error) => !ctrl.signal.aborted && setDone({ key, run, data: kept, error: toError(error) }),
    );
    return () => ctrl.abort();
  }, [enabled, key, run]);
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  if (!enabled) return { data: undefined, error: undefined, loading: false, refreshing: false, retry };
  // With nothing kept, an error does not last over another run: that is the load being tried again.
  const current = done?.key === key && (done.run === run || !done.error || done.data !== undefined) ? done : null;
  return { data: current?.data, error: current?.error, loading: !current, refreshing: !!current && current.run !== run, retry };
}

// The time when the component mounted (render must stay pure, so not Date.now()).
export function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}

// Fetch a detail record for each list item, 6 at a time, filling in a Map as they
// arrive (null = failed). Many congress.gov list endpoints return only IDs.
export function usePooledDetails<T, D>(
  items: T[],
  keyOf: (item: T) => string | null,
  load: (item: T) => Promise<D>,
  enabled = true,
): Map<string, D | null> {
  const [details, setDetails] = useState<Map<string, D | null>>(() => new Map());
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const keys = items.map(keyOf).join('|');
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const todo = items.filter((it) => keyOf(it) != null);
    void pool(
      todo,
      6,
      async (it) => {
        const k = keyOf(it) as string;
        let d: D | null = null;
        try {
          d = await loadRef.current(it);
        } catch {
          d = null;
        }
        if (!ctrl.signal.aborted) setDetails((m) => new Map(m).set(k, d));
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
    // keyOf/items are captured through `keys`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, enabled]);
  return details;
}

/** Over a record kept on screen because reading it again failed. */
export const REFRESH_FAILED = 'Couldn’t refresh';

/** Resolves after ms; rejects with an AbortError as soon as signal is aborted. */
export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))), { once: true });
  });

export function toError(e: unknown): Error {
  if (e instanceof Error) return e;
  // RTK Query errors: { status, data: { error } } or { status, error }.
  const r = e as { status?: unknown; data?: { error?: string }; error?: string; message?: string };
  const msg = r?.data?.error || r?.error || r?.message || (r?.status ? `Request failed (${r.status})` : String(e));
  return new Error(msg);
}

// Throttle a value that changes rapidly (charts redrawing as details stream in).
export function useThrottled<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const wait = Math.max(0, last.current + ms - Date.now());
    const t = setTimeout(() => {
      last.current = Date.now();
      setV(value);
    }, wait);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// A counter for useAsync's `refresh`: bump it to reload (with { forceRefetch } where the loader
// can pass it, which sends Cache-Control: no-cache past the proxy's disk cache).
export function useRefresh() {
  const [n, setN] = useState(0);
  return [n, () => setN((x) => x + 1)] as const;
}

// Load a record per key, 6 at a time, into a Map that only grows (null = failed). Unlike
// usePooledDetails, a key already loaded or in flight isn't fetched again when the key
// list changes, so the list can widen (this page's rows → every roll call) cheaply.
// Bumping `attempt` (useRefresh) tries the failed keys again; until a retry answers, such a
// key is missing from the Map, like one not loaded yet.
export function useKeyedPool<D>(keys: string[], load: (key: string) => Promise<D>, enabled: boolean, attempt = 0): Map<string, D | null> {
  const [state, setState] = useState(() => ({ map: new Map<string, D | null>(), failedAt: new Map<string, number>() }));
  const started = useRef(new Set<string>());
  /** The attempt each failed key last failed in. */
  const failed = useRef(new Map<string, number>());
  const attemptRef = useRef(attempt);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
    attemptRef.current = attempt;
  });
  const sig = keys.join('|');
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const todo = sig ? sig.split('|').filter((k) => !started.current.has(k) || (failed.current.get(k) ?? attempt) < attempt) : [];
    void pool(
      todo,
      6,
      async (k) => {
        started.current.add(k);
        failed.current.delete(k);
        let d: D | null = null;
        try {
          d = await loadRef.current(k);
        } catch {
          d = null;
          failed.current.set(k, attemptRef.current);
        }
        // Kept even after a newer run took over: that run skips keys already started.
        const at = attemptRef.current;
        setState((s) => ({ map: new Map(s.map).set(k, d), failedAt: d === null ? new Map(s.failedAt).set(k, at) : s.failedAt }));
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, [sig, enabled, attempt]);
  return useMemo(() => {
    if (!attempt) return state.map;
    return new Map([...state.map].filter(([k, d]) => d !== null || (state.failedAt.get(k) as number) >= attempt));
  }, [state, attempt]);
}
