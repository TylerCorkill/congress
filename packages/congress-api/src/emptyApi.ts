import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError, type FetchBaseQueryMeta } from '@reduxjs/toolkit/query/react';

// Where the web app's API routes live. The web app leaves it '' (same origin, relative
// URLs); a native app calls setApiOrigin('https://<deployed web app>') once at startup,
// before the first request. The congress.gov key stays in the Go proxy either way.
let origin = '';
// Optional client identifier sent as X-Congress-Client (e.g. 'mobile/1.0.0'), so the
// proxy can tell app traffic apart. Unset on the web.
let client: string | null = null;

export function setApiOrigin(value: string, clientId?: string) {
  if (value !== '' && !/^https?:\/\/[^/]/i.test(value)) {
    throw new Error(`setApiOrigin: expected '' or an http(s) origin, got ${JSON.stringify(value)}`);
  }
  origin = value.replace(/\/+$/, '');
  if (clientId !== undefined) client = clientId;
}

export function getApiOrigin() {
  return origin;
}

// A fetchBaseQuery rooted at `${origin}${path}`, resolved per request so setApiOrigin()
// may run after the APIs are created. A forced refetch (refetch(), forceRefetch: true)
// sends Cache-Control: no-cache, which also skips the proxy's disk cache.
export function apiBaseQuery(path: string): BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError, object, FetchBaseQueryMeta> {
  const queries = new Map<string, ReturnType<typeof fetchBaseQuery>>();
  return (args, api, extra) => {
    const baseUrl = `${origin}${path}`;
    let query = queries.get(baseUrl);
    if (!query) {
      query = fetchBaseQuery({
        baseUrl,
        prepareHeaders: (headers, { forced }) => {
          if (forced) headers.set('Cache-Control', 'no-cache');
          if (client) headers.set('X-Congress-Client', client);
          return headers;
        },
      });
      queries.set(baseUrl, query);
    }
    return query(args, api, extra);
  };
}

// What the server tells a client at startup (apps/web/app/api/config/route.ts).
export type ServerConfig = {
  // The server has no CONGRESS_API_KEY and uses the shared DEMO_KEY (~10 requests an
  // hour): skip per-item detail lookups.
  demoKey: boolean;
};

// Reads /api/config from the configured origin. The web app doesn't need it (the
// layout seeds state.config.demoKey server-side); a native app calls it once after
// setApiOrigin(). Throws on a network error or a non-2xx answer.
export async function fetchServerConfig(init?: { signal?: AbortSignal }): Promise<ServerConfig> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (client) headers['X-Congress-Client'] = client;
  const res = await fetch(`${origin}/api/config`, { headers, signal: init?.signal });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body && typeof body === 'object' && 'error' in body ? String(body.error) : res.statusText;
    throw new Error(`GET /api/config: ${res.status} ${msg}`);
  }
  return { demoKey: !!(body && typeof body === 'object' && 'demoKey' in body && body.demoKey) };
}

// Base for the generated congress.gov endpoints (congressApi.generated.ts).
// Requests go to the web app's proxy (apps/web/app/api/cg), which adds the API key and
// format=json server-side; the generated paths (/bill/{congress}/...) append as-is.
export const emptyApi = createApi({
  reducerPath: 'congressApi',
  baseQuery: apiBaseQuery('/api/cg'),
  // Responses are disk-cached by the proxy; keep them in memory a while too.
  keepUnusedDataFor: 300,
  endpoints: () => ({}),
});
