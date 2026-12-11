// The api.congress.gov client behind the /api/cg proxy: path checks, the key (added here,
// server-side; it never reaches a client), the cache key and upstream error messages.
import { cached, ttlFor } from './cache';
import { HttpError, type Fetched } from './http';
import type { Visitor } from './limit';

export const API_BASE = 'https://api.congress.gov/v3';
/** How long an upstream request may take. */
export const FETCH_TIMEOUT = 120e3;

export const apiKey = () => process.env.CONGRESS_API_KEY || 'DEMO_KEY';
export const isDemoKey = () => apiKey() === 'DEMO_KEY';

/** The api.congress.gov endpoints that may be proxied (first path segment). */
export const ALLOWED_PREFIXES = new Set([
  'bill', 'member', 'law', 'committee', 'congress', 'summaries', 'house-vote',
  'amendment', 'nomination', 'treaty', 'committee-report', 'committee-print', 'committee-meeting', 'hearing',
  'house-communication', 'senate-communication', 'house-requirement', 'crsreport',
  'congressional-record', 'daily-congressional-record', 'bound-congressional-record',
]);

/** Validates the proxied path segments and returns the API path. */
export function checkPath(segs: string[]): string {
  // Segments arrive decoded, so "..%2F" arrives as "../": allow only plain ID characters.
  if (!segs.length || !ALLOWED_PREFIXES.has(segs[0]) || segs.some((s) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s) || s.includes('..'))) {
    throw new HttpError(400, 'Endpoint not allowed');
  }
  return segs.join('/');
}

/** A raw query string as an object, the last value of a repeated name winning. */
export const parseQuery = (search: string) => Object.fromEntries(new URLSearchParams(search));

/** The cache key's query: the params plus format=json, without api_key/fresh, names sorted. */
export function cacheQuery(params: Record<string, string>): string {
  const qs = new URLSearchParams(params);
  qs.set('format', 'json');
  qs.delete('api_key');
  qs.delete('fresh');
  qs.sort();
  return qs.toString();
}

/**
 * GETs an api.congress.gov path as JSON, through the disk cache. format=json is always sent
 * (the API defaults to XML) and the key is added here. An uncached fetch first spends one of
 * v's upstream tokens (limit.ts).
 */
export const congressApi = (v: Visitor, apiPath: string, params: Record<string, string>, fresh: boolean) =>
  congressApiWith(apiPath, params, fresh, () => v.upstream());

/**
 * congressApi with before, if given, awaited before each upstream request (not for cache
 * hits); if it throws, that is the error. The fingerprint build paces itself with it.
 */
export async function congressApiWith(apiPath: string, params: Record<string, string>, fresh: boolean, before?: () => unknown): Promise<Fetched> {
  const qs = cacheQuery(params);
  return cached(`${apiPath}?${qs}`, ttlFor(apiPath), fresh, async () => {
    await before?.();
    const url = `${API_BASE}/${apiPath}?${qs}&api_key=${encodeURIComponent(apiKey())}`;
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT) });
      text = await res.text();
    } catch (e) {
      throw new Error(`fetch failed: ${causeOf(e)}`);
    }
    if (!res.ok) throw new HttpError(res.status, upstreamMessage(res.status, text), res.headers.get('Retry-After') ?? '');
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`api.congress.gov returned invalid JSON for ${apiPath}`);
    }
  });
}

/** A failed fetch's reason, without the request URL (it carries the key). */
export function causeOf(e: unknown): string {
  const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  return cause instanceof Error ? cause.message : String(cause);
}

/** The error message of a failed congress.gov response: error.message, else error, else the first 300 characters. */
export function upstreamMessage(status: number, text: string): string {
  if (status === 429) {
    return isDemoKey() ? 'Rate limit hit (DEMO_KEY allows ~10 requests/hour; add CONGRESS_API_KEY to apps/web/.env).' : 'Rate limit hit (try again shortly).';
  }
  let msg: unknown = text.slice(0, 300);
  try {
    const j = JSON.parse(text);
    msg = j?.error?.message || j?.error || msg;
  } catch {
    // Not JSON: keep the text.
  }
  return typeof msg === 'string' ? msg : JSON.stringify(msg);
}
