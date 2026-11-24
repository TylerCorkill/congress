import { NextRequest } from 'next/server';
import { ALLOWED_PREFIXES, congressApi } from '@/lib/server/congress';
import { handle, HttpError } from '@/lib/server/http';

// Proxy: /api/cg/<congress.gov path>?<params> -> https://api.congress.gov/v3/<path>
// (JSON, key added server-side, disk-cached). The generated RTK Query endpoints
// (store/congressApi.generated.ts) call this. ?fresh=1 or Cache-Control: no-cache
// (sent on a forced RTK Query refetch) skips the cache.
export const GET = handle(async (req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) => {
  const segs = (await params).path;
  const apiPath = segs.join('/').replace(/\/+$/, '');
  // Segments are decoded, so "..%2F" arrives as "../": allow only plain ID characters.
  if (!ALLOWED_PREFIXES.has(segs[0]) || segs.some((s) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s) || s.includes('..'))) {
    throw new HttpError(400, 'Endpoint not allowed');
  }
  const query = Object.fromEntries(req.nextUrl.searchParams);
  const fresh = query.fresh === '1' || /no-cache/i.test(req.headers.get('cache-control') || '');
  return congressApi(apiPath, query, { fresh });
});
