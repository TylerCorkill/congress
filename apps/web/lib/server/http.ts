// Code shared by the Route Handlers in app/api and app/.well-known: the {error} JSON
// responses, the Fetched headers and path-number parsing. Server only (Node).
import { HttpError } from './errors';
import { admit, countRequest, type Visitor } from './limit';

export { HttpError };

/**
 * A JSON body with the time it was produced (fetched upstream, Unix ms) and how long the
 * cache keeps it (ms). Sent as the body plus X-Fetched-At (Unix ms) and X-Cache-TTL (seconds),
 * which the store's responseMeta middleware reads.
 */
export type Fetched = { kind: 'fetched'; body: unknown; at: number; ttl: number };

/** The answer of the fingerprint and title search routes while their list is being built: sent with 202. */
export type FingerprintPending = { building: true; done: number; total: number };

const isFetched = (v: unknown): v is Fetched => typeof v === 'object' && v !== null && (v as Fetched).kind === 'fetched';
const isPending = (v: unknown): v is FingerprintPending => typeof v === 'object' && v !== null && (v as FingerprintPending).building === true;

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** fn's error as {error} JSON with the HttpError's status (500 for anything else, logged). */
export function errorResponse(e: unknown): Response {
  const status = e instanceof HttpError ? e.status : 500;
  if (status >= 500) console.error('api error:', e);
  const headers: Record<string, string> = e instanceof HttpError && e.retryAfter ? { 'Retry-After': e.retryAfter } : {};
  return json(status, { error: e instanceof Error ? e.message : String(e) }, headers);
}

/**
 * Runs fn and sends its value as JSON (Cache-Control: no-store), or its error as {error}.
 * A Fetched value is sent as its body with X-Fetched-At and X-Cache-TTL; a
 * FingerprintPending with 202.
 */
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  let v: unknown;
  try {
    v = await fn();
  } catch (e) {
    return errorResponse(e);
  }
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (isFetched(v)) {
    headers['X-Fetched-At'] = String(v.at);
    headers['X-Cache-TTL'] = String(Math.floor(v.ttl / 1000));
    v = v.body;
  }
  // Still building: the client polls until the 200.
  return json(isPending(v) ? 202 : 200, v, headers);
}

/**
 * handle for an API route: admits the request under the per-client limits (limit.ts),
 * 429 if it's over, and passes fn the request's Visitor, whose upstream() a route calls
 * before each uncached fetch (congressApi does).
 */
export async function serve(req: Request, fn: (v: Visitor) => Promise<unknown>): Promise<Response> {
  const { visitor, error } = admit(req.headers);
  try {
    return await handle(() => (error ? Promise.reject(error) : fn(visitor)));
  } finally {
    countRequest(visitor);
  }
}

/** A positive integer path parameter, parsed like Number(): " 17 ", "1e2", "17.0" and "0x11" pass. */
export function int(s: string): number {
  const n = Number(s);
  if (!Number.isInteger(n) || n <= 0 || n > 2 ** 53) throw new HttpError(400, `Invalid number: ${s}`);
  return n;
}
