'use client';

import { useEffect, useRef, useState } from 'react';
import { pool } from '@congress/core/fetching';

// Load a record per key, 6 at a time, into a Map that only grows (null = failed). Unlike
// usePooledDetails, a key already loaded or in flight isn't fetched again when the key
// list changes, so the list can widen (this page's rows → every roll call) cheaply.
export function useKeyedPool<D>(keys: string[], load: (key: string) => Promise<D>, enabled: boolean): Map<string, D | null> {
  const [map, setMap] = useState<Map<string, D | null>>(() => new Map());
  const started = useRef(new Set<string>());
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const sig = keys.join('|');
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const todo = sig ? sig.split('|').filter((k) => !started.current.has(k)) : [];
    void pool(
      todo,
      6,
      async (k) => {
        started.current.add(k);
        let d: D | null = null;
        try {
          d = await loadRef.current(k);
        } catch {
          d = null;
        }
        // Kept even after a newer run took over: that run skips keys already started.
        setMap((m) => new Map(m).set(k, d));
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, [sig, enabled]);
  return map;
}
