// Helpers for the server tests (not shipped; excluded from coverage).
import { afterEach, beforeEach, jest } from '@jest/globals';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { resetFingerprints } from './fingerprint';
import { resetLimits } from './limit';
import { resetTitles } from './titles';

const ENV = [
  'CONGRESS_API_KEY', 'CONGRESS_CACHE_DIR', 'VERCEL', 'APPLE_TEAM_ID', 'ANDROID_CERT_SHA256', 'APP_BUNDLE_ID',
  'API_RATE_LIMIT', 'API_UPSTREAM_LIMIT', 'API_UPSTREAM_LIMIT_TOTAL', 'API_TRUSTED_PROXIES',
];

/**
 * Isolates each test: its own cache dir, a test API key, no rate limits (set the API_* variables
 * and call resetLimits() to test them), no builds, console captured. Returns the cache dir getter.
 */
export function serverTest() {
  const saved: Record<string, string | undefined> = {};
  let dir = '';
  beforeEach(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    for (const k of ENV) delete process.env[k];
    dir = await mkdtemp(path.join(tmpdir(), 'congress-api-test-'));
    process.env.CONGRESS_CACHE_DIR = dir;
    process.env.CONGRESS_API_KEY = 'test-key';
    process.env.API_RATE_LIMIT = '0';
    process.env.API_UPSTREAM_LIMIT = '0';
    process.env.API_UPSTREAM_LIMIT_TOTAL = '0';
    resetLimits();
    resetFingerprints();
    resetTitles();
    for (const m of ['log', 'warn', 'error'] as const) jest.spyOn(console, m).mockImplementation(() => {});
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    for (const k of ENV) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    await rm(dir, { recursive: true, force: true });
  });
  return { dir: () => dir };
}

export type Call = { url: string; init?: RequestInit };

/** Replaces fetch with handler; returns the calls made. */
export function stubFetch(handler: (url: string) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url);
  });
  return calls;
}

export const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export const req = (url: string, headers: Record<string, string> = {}) => new Request(`http://localhost${url}`, { headers });

/** A response's status, headers of interest and parsed body. */
export async function read(res: Response) {
  return { status: res.status, body: await res.json(), header: (n: string) => res.headers.get(n) };
}
