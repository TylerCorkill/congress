import { jest } from '@jest/globals';
import { setApiOrigin } from '@congress/api/base';

// Stubs globalThis.fetch for tests that go through the stores (RTK Query's fetchBaseQuery
// passes a Request object, not a URL string; fetchServerConfig passes a string), and points
// the API origin at http://test.local (a relative URL throws in Node).
//
//   const stub = stubFetch({
//     '/api/cg/bill/119/hr/1': { body: billDetailEnvelope(), headers: { 'X-Fetched-At': '1700000000000', 'X-Cache-TTL': '1800' } },
//     '/api/cg/bill/119': (call) => ({ status: 429, headers: { 'Retry-After': '30' }, body: { error: 'rate limited' } }),
//     '/api/senate/vote': { text: '<html>not json</html>', status: 502 },
//   });
//   ... exercise ...
//   expect(stub.calls.map((c) => c.path)).toEqual([...]);
//   stub.restore();   // in afterEach

export const TEST_ORIGIN = 'http://test.local';

export type StubReply = {
  /** HTTP status, default 200. */
  status?: number;
  /** Extra response headers (X-Fetched-At, X-Cache-TTL, Retry-After, ...). */
  headers?: Record<string, string>;
  /** JSON body (serialised, Content-Type application/json). */
  body?: unknown;
  /** Raw body text (not JSON). Wins over `body`. */
  text?: string;
  /** Resolve after this many ms of (fake) timer time, or reject with it when an Error. */
  delay?: number;
  /** Make fetch reject with this error (a network failure). */
  error?: Error;
};

export type StubCall = {
  url: string;
  /** URL pathname, e.g. /api/cg/bill/119/hr/1 */
  path: string;
  /** Parsed query string. */
  query: URLSearchParams;
  method: string;
  /** Request headers (lower-cased names). */
  headers: Record<string, string>;
};

/** A reply, or a function from the call to one (or to a Promise of one). */
export type StubRoute = StubReply | ((call: StubCall) => StubReply | Promise<StubReply>);

/**
 * Route keys: `'/api/cg/bill/119'` matches the pathname exactly; `'/api/cg/bill/119?offset=20'`
 * also requires those query params (extras are fine); a RegExp-like `'re:^/api/cg/bill/'` matches
 * the pathname by regular expression. The most specific (query-matching) key wins over a plain one.
 * No match: a 404 `{error: 'no stub for <path>'}` is returned and recorded in `stub.unmatched`.
 */
export type StubRoutes = Record<string, StubRoute>;

export type FetchStub = {
  /** Every call, in order. */
  calls: StubCall[];
  /** Calls no route matched. */
  unmatched: StubCall[];
  /** The calls to one pathname (exact or `re:`). */
  callsTo(pathOrRe: string | RegExp): StubCall[];
  /** Add or replace routes after creation. */
  set(routes: StubRoutes): void;
  /**
   * Hold replies (made now or later) until the returned function is called: every reply, or only
   * the calls to one pathname (exact or RegExp). Use it to see a loading state for certain:
   * `const release = stub.hold(); render(...); expect(loading); release();`. A `delay` is not
   * enough for that: a slow machine can take longer to render than the delay.
   */
  hold(pathOrRe?: string | RegExp): () => void;
  /** The underlying jest.spyOn mock. */
  mock: ReturnType<typeof jest.spyOn>;
  /** Restore the real fetch (call in afterEach). */
  restore(): void;
};

type Compiled = { key: string; test: (call: StubCall) => boolean; specificity: number; route: StubRoute };

function compile(key: string, route: StubRoute): Compiled {
  if (key.startsWith('re:')) {
    const re = new RegExp(key.slice(3));
    return { key, test: (c) => re.test(c.path), specificity: 0, route };
  }
  const q = key.indexOf('?');
  const path = q < 0 ? key : key.slice(0, q);
  const need = q < 0 ? new URLSearchParams() : new URLSearchParams(key.slice(q + 1));
  return {
    key,
    test: (c) => c.path === path && [...need].every(([k, v]) => c.query.get(k) === v),
    specificity: 1 + [...need].length,
    route,
  };
}

export function stubFetch(routes: StubRoutes = {}): FetchStub {
  setApiOrigin(TEST_ORIGIN);
  let compiled: Compiled[] = [];
  const calls: StubCall[] = [];
  const unmatched: StubCall[] = [];
  const set = (r: StubRoutes) => {
    compiled = [...compiled.filter((c) => !(c.key in r)), ...Object.entries(r).map(([k, v]) => compile(k, v))].sort((a, b) => b.specificity - a.specificity);
  };
  set(routes);

  const holds = new Set<{ test: (c: StubCall) => boolean; until: Promise<void> }>();
  const hold = (p?: string | RegExp) => {
    let release!: () => void;
    const h = { test: (c: StubCall) => (p === undefined ? true : typeof p === 'string' ? c.path === p : p.test(c.path)), until: new Promise<void>((r) => (release = r)) };
    holds.add(h);
    return () => {
      holds.delete(h);
      release();
    };
  };

  const mock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input instanceof URL ? input.href : input, init);
    const url = new URL(req.url);
    const headers: Record<string, string> = {};
    req.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
    if (init?.headers) new Headers(init.headers).forEach((v, k) => (headers[k.toLowerCase()] = v));
    const call: StubCall = { url: req.url, path: url.pathname, query: url.searchParams, method: req.method, headers };
    calls.push(call);
    const hit = compiled.find((c) => c.test(call));
    if (!hit) unmatched.push(call);
    const reply: StubReply = !hit
      ? { status: 404, body: { error: `no stub for ${url.pathname}` } }
      : typeof hit.route === 'function'
        ? await hit.route(call)
        : hit.route;
    for (const h of [...holds]) if (h.test(call)) await h.until;
    if (reply.error) throw reply.error;
    if (reply.delay) await new Promise((r) => setTimeout(r, reply.delay));
    const status = reply.status ?? 200;
    const h = new Headers(reply.headers);
    let text: string;
    if (reply.text !== undefined) text = reply.text;
    else {
      text = JSON.stringify(reply.body ?? null);
      if (!h.has('Content-Type')) h.set('Content-Type', 'application/json');
    }
    // 204/304 responses can't have a body.
    return new Response([204, 205, 304].includes(status) ? null : text, { status, headers: h });
  });

  return {
    calls,
    unmatched,
    callsTo: (p) => calls.filter((c) => (typeof p === 'string' ? c.path === p : p.test(c.path))),
    set,
    hold,
    mock,
    restore: () => mock.mockRestore(),
  };
}
