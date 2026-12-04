// Where a recorded upstream response lives in fixtures/upstream/ (shared by the fixture
// server and packages/congress-api/openapi/record.mjs, so the two can't disagree).
//
//   congress.gov  /v3/<path>?<query>  ->  congress/<path>[@<query>].json
//   senate.gov    /<path>             ->  senate/<path>              (the raw XML)
//
// <query> is the request's query without api_key and format, names sorted, encoded
// like URLSearchParams (which is how the Go proxy encodes it too): bill/118/hr@limit=50&
// offset=0&sort=updateDate+desc.json. A path without a query has no "@" part.

export const UPSTREAM = new URL('../upstream/', import.meta.url);

/** The fixture file (relative to UPSTREAM) for a request, or null for a path it can't name. */
export function fixtureFile(pathname, search = '') {
  const segs = pathname.split('/').filter(Boolean);
  if (!segs.length || segs.some((s) => s === '.' || s === '..' || s.includes('\\'))) return null;
  if (segs[0] === 'v3') {
    if (segs.length < 2) return null;
    const q = new URLSearchParams(search);
    q.delete('api_key');
    q.delete('format');
    q.sort();
    const qs = q.toString();
    return `congress/${segs.slice(1).join('/')}${qs ? `@${qs}` : ''}.json`;
  }
  return `senate/${segs.join('/')}`;
}

/** Drop api_key=... from any URL inside a response body. */
export const stripKey = (text) => text.replace(/([?&])api_key=[^&"'\s<]*(&?)/g, (_, sep, amp) => (amp ? sep : ''));
