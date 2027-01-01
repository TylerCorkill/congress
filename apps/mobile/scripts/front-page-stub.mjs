// A stand-in API for trying the phone's front page. Never part of the app.
//
//   node scripts/front-page-stub.mjs [week|quiet] [--offline]
//   EXPO_PUBLIC_API_ORIGIN=http://localhost:3100 npm run ios     # Android: 10.0.2.2:3100
//
// It answers the law list, the vote lists, vote details and bill titles from the fixtures of the
// week of December 11, 2026 (for any Congress and session, the records still marked 119, so a
// headline opens the right bill), and passes everything else to the dev server (UPSTREAM,
// default http://localhost:3000). `week` moves the fixtures' dates to the last few days;
// `quiet` answers those lists empty. `--offline` is for a machine with no API key: no dev
// server, and the bill list, bills and members are fixtures too. PORT is 3100 by default.
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';

// The fixtures are TypeScript that imports without extensions.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (!specifier.startsWith('.')) throw e;
      return next(`${specifier}.ts`, context);
    }
  },
});

const fixtures = '../../../packages/test-utils/src/fixtures';
const { decemberWeekRoutes } = await import(`${fixtures}/frontPage.ts`);
const { billDetail, billEnvelope, billsEnvelope, decemberWeekLaws, decemberWeekVotedBills } = await import(`${fixtures}/bills.ts`);
const { memberEnvelope } = await import(`${fixtures}/members.ts`);

const mode = process.argv.includes('quiet') ? 'quiet' : 'week';
const offline = process.argv.includes('--offline');
const port = Number(process.env.PORT || 3100);
const upstream = process.env.UPSTREAM || 'http://localhost:3000';

const routes = decemberWeekRoutes();
const bills = [...decemberWeekVotedBills, ...decemberWeekLaws];
const titles = new Map(bills.map((b) => [`${b.type.toLowerCase()}/${b.number}`, b]));

/** Moves every date so that the week's last day, December 11, is yesterday (Eastern). */
function moved(body) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const shift = Date.parse(today) - 864e5 - Date.parse('2026-12-11');
  return JSON.parse(JSON.stringify(body).replace(/20\d\d-\d\d-\d\d/g, (day) => new Date(Date.parse(day) + shift).toISOString().slice(0, 10)));
}

/** The front page's lists and vote details; undefined for what isn't one of them. */
function frontPage(path, query) {
  const empty = mode === 'quiet';
  let m;
  // The counts frame asks for one law to read the total: that is not the front page's.
  if (/^\/api\/cg\/law\/\d+$/.test(path) && query.get('limit') === '250') return empty ? billsEnvelope([]) : moved(routes['/api/cg/law/119'].body);
  if (/^\/api\/cg\/house-vote\/\d+\/\d+$/.test(path)) return empty ? { houseRollCallVotes: [] } : moved(routes['/api/cg/house-vote/119/2'].body);
  if (/^\/api\/votes\/senate\/\d+\/\d+$/.test(path)) return empty ? { ...routes['/api/votes/senate/119/2'].body, votes: [] } : moved(routes['/api/votes/senate/119/2'].body);
  if (!empty && (m = /^\/api\/cg\/house-vote\/\d+\/\d+\/(\d+)$/.exec(path))) {
    const found = routes[`/api/cg/house-vote/119/2/${m[1]}`];
    return found && moved(found.body);
  }
}

async function forward(req) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([name]) => !['host', 'connection', 'accept-encoding'].includes(name)));
  const res = await fetch(upstream + req.url, { headers });
  const kept = ['content-type', 'x-fetched-at', 'x-cache-ttl', 'retry-after'].flatMap((name) => (res.headers.has(name) ? [[name, res.headers.get(name)]] : []));
  return { status: res.status, headers: Object.fromEntries(kept), text: await res.text() };
}

const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, text: JSON.stringify(body) });

/** With no dev server: the bill list, each of its bills, any member and the config. */
function fixtureReply(path, query) {
  let m;
  if (path === '/api/config') return json(200, { demoKey: false });
  if (/^\/api\/cg\/bill\/\d+$/.test(path)) return json(200, billsEnvelope(bills, { pagination: { count: bills.length } }));
  if (/^\/api\/cg\/law\/\d+$/.test(path)) return json(200, billsEnvelope(decemberWeekLaws.slice(0, Number(query.get('limit')) || 50), { pagination: { count: decemberWeekLaws.length } }));
  if ((m = /^\/api\/cg\/bill\/\d+\/([a-z]+\/\d+)$/.exec(path)) && titles.has(m[1])) {
    const { type, number, title } = titles.get(m[1]);
    return json(200, billEnvelope(billDetail({ type, number, title })));
  }
  if (/^\/api\/cg\/member\/[A-Z]\d+$/.test(path)) return json(200, memberEnvelope());
  return json(404, { error: 'not in the stub' });
}

async function reply(req) {
  const { pathname, searchParams } = new URL(req.url, 'http://stub');
  const front = frontPage(pathname, searchParams);
  if (front) return json(200, front);
  if (offline) return fixtureReply(pathname, searchParams);
  const res = await forward(req);
  // A bill keeps the server's own record, under the fixture's title.
  const known = /^\/api\/cg\/bill\/\d+\/([a-z]+\/\d+)$/.exec(pathname);
  if (!known || !titles.has(known[1])) return res;
  if (res.status !== 200) return fixtureReply(pathname, searchParams);
  const body = JSON.parse(res.text);
  body.bill.title = titles.get(known[1]).title;
  return { ...res, text: JSON.stringify(body) };
}

createServer(async (req, res) => {
  const out = await reply(req).catch((e) => json(502, { error: `stub: ${e.message}` }));
  console.log(out.status, req.url);
  res.writeHead(out.status, out.headers);
  res.end(out.text);
}).listen(port, () => console.log(`front page stub on http://localhost:${port}: ${mode}${offline ? ', offline' : `, over ${upstream}`}`));
