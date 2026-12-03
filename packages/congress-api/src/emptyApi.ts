import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError, type FetchBaseQueryMeta } from '@reduxjs/toolkit/query/react';

// Where the web app's API routes live. The web app leaves it '' (same origin, relative
// URLs); a native app calls setApiOrigin('https://<deployed web app>') once at startup,
// before the first request. The congress.gov key stays in the Go proxy either way.
let origin = '';
// Optional client identifier sent as X-Congress-Client (e.g. 'mobile/1.0.0'), so the
// proxy can tell app traffic apart. Unset on the web.
let client: string | null = null;

export function setApiOrigin(value: string, clientId?: string) {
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
