// Disk cache: <sha1(key)>.json files holding {t, key, body}. It lives under .next/cache
// (Next's own cache dir, kept across builds) rather than in the project: the dev server
// watches project files, and a write per API response there would trigger a rebuild and a
// full page reload each time. The path is relative to the working directory, which is
// apps/web under `next dev` and `next start`. On Vercel the deployment's files are read-only,
// so the cache goes to the temp dir; CONGRESS_CACHE_DIR overrides both.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { currentCongress } from '@congress/core/format';
import type { Fetched } from './http';

export const MINUTE = 60e3;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const cacheDir = () =>
  process.env.CONGRESS_CACHE_DIR || (process.env.VERCEL ? path.join(tmpdir(), 'congress-api') : path.join('.next', 'cache', 'congress-api'));

/**
 * How long a congress.gov response (or an aggregate built from them, keyed by its own path) stays
 * fresh, in ms. builtAt: when it was written (now, if it is about to be).
 */
export function ttlFor(apiPath: string, builtAt = Date.now()): number {
  const whole = /^(?:fingerprint|titles)\/v\d+\/(\d+)$/.exec(apiPath);
  // A whole Congress's fingerprint (fingerprint.ts) or bill titles (titles.ts): 30 days if it
  // was built once the Congress was over, else a day, so it is built again after the end.
  if (whole) return Number(whole[1]) >= currentCongress(builtAt) ? DAY : 30 * DAY;
  if (apiPath.startsWith('member')) return DAY;
  if (apiPath.startsWith('congress')) return 7 * DAY;
  // A published roll call or Record issue doesn't change; the charts fetch hundreds.
  if (/^house-vote\/\d+\/\d+\/\d+(\/members)?$/.test(apiPath)) return 30 * DAY;
  if (/^daily-congressional-record\/\d+\/\d+$/.test(apiPath)) return 7 * DAY;
  return 30 * MINUTE;
}

const cacheFile = (key: string) => path.join(cacheDir(), createHash('sha1').update(key).digest('hex') + '.json');

/** A life in ms, or how to tell it from when the entry was written (ttlFor). */
export type Ttl = number | ((builtAt: number) => number);
const lifeOf = (ttl: Ttl, builtAt: number) => (typeof ttl === 'function' ? ttl(builtAt) : ttl);

/** The body cached under key if it is younger than ttl, without producing it when it isn't. */
export async function readCached(key: string, ttl: Ttl): Promise<Fetched | null> {
  let entry: { t?: unknown; body?: unknown };
  try {
    entry = JSON.parse(await readFile(cacheFile(key), 'utf8'));
  } catch {
    return null; // missing or unreadable: produce it
  }
  if (typeof entry?.t !== 'number' || entry.body === undefined || entry.body === null) return null;
  const life = lifeOf(ttl, entry.t);
  return Date.now() - entry.t >= life ? null : { kind: 'fetched', body: entry.body, at: entry.t, ttl: life };
}

/** The body cached under key if it is younger than ttl (and fresh is false), else produce()'s, stored. */
export async function cached(key: string, ttl: Ttl, fresh: boolean, produce: () => Promise<unknown>): Promise<Fetched> {
  if (!fresh) {
    const hit = await readCached(key, ttl);
    if (hit) return hit;
  }
  const body = await produce();
  const at = Date.now();
  try {
    await write(cacheFile(key), JSON.stringify({ t: at, key, body }));
  } catch (e) {
    console.error(`cache write ${key}:`, e); // still serve the response
  }
  return { kind: 'fetched', body, at, ttl: lifeOf(ttl, at) };
}

let tmpSeq = 0;

// Through a temporary file, so a concurrent reader never sees a half-written entry.
async function write(file: string, data: string) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.tmp-${process.pid}-${++tmpSeq}`);
  try {
    await writeFile(tmp, data);
    await rename(tmp, file);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
}
