// Fixture upstream: serves the recorded congress.gov and senate.gov responses in
// fixtures/upstream/ (layout in fixture-path.mjs) so the app, Go tests and e2e suites run
// without the network. No dependencies.
//
//   npm run fixtures:serve                 (FIXTURES_PORT, default 4010)
//   CONGRESS_API_KEY=fixtures API_UPSTREAM_LIMIT=0 API_UPSTREAM_LIMIT_TOTAL=0 \
//     CONGRESS_API_BASE=http://localhost:4010/v3 SENATE_BASE=http://localhost:4010 PORT=4100 npm run dev
//
// congress.gov is under /v3/..., senate.gov at the root (/legislative/LIS/...). Matching is
// by path and sorted query, ignoring api_key and format. A request with no fixture is
// logged as "miss" and answered 404 (add its path to fixtures/paths.txt and run
// npm run fixtures:record); a recorded upstream 404 (<file>.404) is replayed. Magic requests, for error and loading states:
//   - any path containing 99429 (e.g. /v3/bill/118/hr/99429): 429 with Retry-After: 120
//   - any path containing 99500 (e.g. /v3/bill/118/hr/99500): 500
//   - a /slow/<ms> prefix delays the rest of the path by <ms> (CONGRESS_API_BASE=
//     http://localhost:4010/slow/3000/v3 makes every congress.gov call slow);
//     FIXTURES_DELAY_MS delays every response.
// member/{id}/sponsored-legislation pages without a fixture are an empty list ("stub"):
// the fingerprint reads every member's list, and only some are recorded (paths.txt).

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fixtureFile, UPSTREAM } from './fixture-path.mjs';

const port = Number(process.env.FIXTURES_PORT || 4010);
const delayAll = Number(process.env.FIXTURES_DELAY_MS || 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function send(res, status, type, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': type, ...headers });
  res.end(body);
}
const json = (res, status, body, headers) => send(res, status, 'application/json', JSON.stringify(body), headers);

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://fixtures');
  let path = url.pathname;
  let delay = delayAll;
  const slow = path.match(/^\/slow\/(\d+)(\/.*)$/);
  if (slow) {
    delay += Number(slow[1]);
    path = slow[2];
  }
  if (delay) await sleep(delay);

  const log = (what) => console.log(`${what} ${req.method} ${path}${url.search.replace(/([?&])api_key=[^&]*/, '$1api_key=…')}`);
  if (path.includes('99429')) {
    log('429');
    return json(res, 429, { error: { code: 'OVER_RATE_LIMIT', message: 'You have exceeded your rate limit. (fixture)' } }, { 'Retry-After': '120' });
  }
  if (path.includes('99500')) {
    log('500');
    return json(res, 500, { error: 'Internal server error (fixture)' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'GET only' });

  const file = fixtureFile(path, url.search);
  if (file) {
    try {
      const body = await readFile(new URL(file, UPSTREAM));
      return send(res, 200, file.endsWith('.json') ? 'application/json' : 'text/xml; charset=utf-8', body);
    } catch {
      // not recorded as a 200: try a recorded 404
    }
    try {
      const body = await readFile(new URL(`${file}.404`, UPSTREAM));
      return send(res, 404, file.endsWith('.json') ? 'application/json' : 'text/html', body);
    } catch {
      // fall through to the stub and the miss
    }
  }
  const sponsored = path.match(/^\/v3\/member\/([A-Z]\d{6})\/sponsored-legislation$/);
  if (sponsored) {
    log('stub');
    return json(res, 200, { sponsoredLegislation: [], pagination: { count: 0 }, request: { bioguideId: sponsored[1], contentType: 'application/json', format: 'json' } });
  }
  log('miss');
  json(res, 404, { error: `No fixture for ${path}${url.search} (${file ?? 'unmappable path'})` });
}).listen(port, () => console.log(`Fixture upstream on http://localhost:${port} (congress.gov: /v3, senate.gov: /)`));
