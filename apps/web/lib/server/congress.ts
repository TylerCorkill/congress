import 'server-only';
import { cached, ttlFor } from './cache';
import { HttpError } from './http';

const API_BASE = 'https://api.congress.gov/v3';

export const apiKey = () => process.env.CONGRESS_API_KEY || 'DEMO_KEY';
export const isDemoKey = () => apiKey() === 'DEMO_KEY';

// Only these api.congress.gov endpoints may be proxied (first path segment).
export const ALLOWED_PREFIXES = new Set([
  'bill', 'member', 'law', 'committee', 'congress', 'summaries', 'house-vote',
  'amendment', 'nomination', 'treaty', 'committee-report', 'committee-print', 'committee-meeting', 'hearing',
  'house-communication', 'senate-communication', 'house-requirement', 'crsreport',
  'congressional-record', 'daily-congressional-record', 'bound-congressional-record',
]);

// GET an api.congress.gov path as JSON, through the disk cache. format=json is
// always sent (the API defaults to XML) and the key is added here, server-side.
export async function congressApi(apiPath: string, params: Record<string, string> = {}, opts: { fresh?: boolean } = {}) {
  const qs = new URLSearchParams(params);
  qs.set('format', 'json');
  qs.delete('api_key');
  qs.delete('fresh');
  qs.sort();
  const key = `${apiPath}?${qs}`;
  return cached(
    key,
    ttlFor(apiPath),
    async () => {
      qs.set('api_key', apiKey());
      const res = await fetch(`${API_BASE}/${apiPath}?${qs}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const text = await res.text();
      if (!res.ok) {
        let msg: unknown = text.slice(0, 300);
        try {
          const j = JSON.parse(text);
          msg = j.error?.message || j.error || msg;
        } catch {
          // Not JSON: keep the text.
        }
        if (res.status === 429)
          msg = `Rate limit hit (${isDemoKey() ? 'DEMO_KEY allows ~10 requests/hour; add CONGRESS_API_KEY to apps/web/.env' : 'try again shortly'}).`;
        throw new HttpError(res.status, typeof msg === 'string' ? msg : JSON.stringify(msg));
      }
      return JSON.parse(text) as unknown;
    },
    opts,
  );
}
