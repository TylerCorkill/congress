import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

// Disk cache: <sha1(key)>.json files holding { t, key, body }. It lives under
// .next/cache (Next's own cache dir, kept across builds) rather than in the
// project: the dev server watches project files, and a write per API response
// there would trigger a rebuild and full page reload each time.
const CACHE_DIR = path.join(process.cwd(), '.next', 'cache', 'congress-api');

const HOUR = 3600e3;
const DAY = 24 * HOUR;

// How long a congress.gov response stays fresh, by API path.
export function ttlFor(apiPath: string): number {
  if (apiPath.startsWith('member')) return DAY;
  if (apiPath.startsWith('congress')) return 7 * DAY;
  // A published roll call or Record issue doesn't change; the charts fetch hundreds.
  if (/^house-vote\/\d+\/\d+\/\d+(\/members)?$/.test(apiPath)) return 30 * DAY;
  if (/^daily-congressional-record\/\d+\/\d+$/.test(apiPath)) return 7 * DAY;
  return 30 * 60e3;
}

export async function cached<T>(key: string, ttlMs: number, producer: () => Promise<T>, { fresh = false } = {}): Promise<T> {
  const file = path.join(CACHE_DIR, crypto.createHash('sha1').update(key).digest('hex') + '.json');
  if (!fresh) {
    try {
      const entry = JSON.parse(await fs.readFile(file, 'utf8'));
      if (Date.now() - entry.t < ttlMs) return entry.body as T;
    } catch {
      // Missing or unreadable: fetch it.
    }
  }
  const body = await producer();
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify({ t: Date.now(), key, body }));
  return body;
}

export const TTL = { HOUR, DAY };
