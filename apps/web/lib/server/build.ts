// A whole-Congress list that takes many upstream requests (fingerprint.ts, titles.ts): served
// from the disk cache, else built in the background while the route answers 202 with progress.
import { cached, readCached, ttlFor } from './cache';
import type { Fetched, FingerprintPending } from './http';

export type Build = { running: boolean; done: number; total: number; error?: unknown };
/** Each Congress's build, per server process. */
export type Builds = Map<number, Build>;
export const newBuilds = (): Builds => new Map();

type Options = {
  id: number;
  /** The cache key; ttlFor says how long it lasts. */
  key: string;
  fresh: boolean;
  keepAlive: (p: Promise<unknown>) => void;
  /** Makes the value to cache, counting in b.done and b.total as it goes. */
  build: (b: Build) => Promise<unknown>;
  /** A cached value that this turns away is built again. */
  usable?: (hit: Fetched) => Fetched | null;
};

/**
 * The cached value (a Fetched), or a FingerprintPending while a build runs. fresh starts a
 * rebuild. A build that failed reports its error once; the next request starts over.
 * keepAlive receives the build's promise, so the platform lets it finish after the response
 * (Next's after()).
 */
export async function cachedOrBuilding(builds: Builds, { id, key, fresh, keepAlive, build, usable = (hit) => hit }: Options): Promise<Fetched | FingerprintPending> {
  let b = builds.get(id);
  if (!b) builds.set(id, (b = { running: false, done: 0, total: 0 }));
  if (b.running) return { building: true, done: b.done, total: b.total };
  if (b.error !== undefined) {
    const e = b.error;
    b.error = undefined;
    throw e;
  }
  const life = (builtAt: number) => ttlFor(key, builtAt);
  if (!fresh) {
    const found = await readCached(key, life);
    const hit = found && usable(found);
    if (hit) return hit;
    // Another request may have started a build while the cache was read.
    if (b.running) return { building: true, done: b.done, total: b.total };
  }
  const state = b;
  Object.assign(state, { running: true, done: 0, total: 0 });
  keepAlive(
    cached(key, life, true, () => build(state)).then(
      () => Object.assign(state, { running: false }),
      (error: unknown) => Object.assign(state, { running: false, error }),
    ),
  );
  return { building: true, done: 0, total: 0 };
}
