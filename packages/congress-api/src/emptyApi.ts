import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

// Base for the generated congress.gov endpoints (congressApi.generated.ts).
// Requests go to the web app's proxy (apps/web/app/api/cg), which adds the API key and
// format=json server-side; the generated paths (/bill/{congress}/...) append as-is.
export const emptyApi = createApi({
  reducerPath: 'congressApi',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api/cg',
    // A forced refetch (refetch(), forceRefetch: true) also skips the proxy's disk cache.
    prepareHeaders: (headers, { forced }) => {
      if (forced) headers.set('Cache-Control', 'no-cache');
      return headers;
    },
  }),
  // Responses are disk-cached by the proxy; keep them in memory a while too.
  keepUnusedDataFor: 300,
  endpoints: () => ({}),
});
