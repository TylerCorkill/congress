// Samples api.congress.gov to learn what each endpoint really returns, because the
// official spec (congress.json) describes only the inner record of each response:
// it says GET /bill/{congress}/{type}/{number} returns BillDetail, but the API
// returns { bill: BillDetail, request } and lists return { bills: [...], pagination }.
// Many fields (title, cosponsors, laws, ...) are missing from the spec too.
//
// This crawls the API from a few seed paths, following the `url` links in each
// response to reach detail and sub-resource endpoints, samples each spec path a
// few times, and writes the JSON schema inferred from those samples to
// openapi/observed.json. openapi/patch.mjs merges it into the spec before codegen.
//
//   npm run sample -w @congress/api   (needs CONGRESS_API_KEY in apps/web/.env
//                                      or the environment; ~600 requests)

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = new URL('.', import.meta.url);
// The key lives with the app that uses it: apps/web/.env.
const envFile = new URL('../../../apps/web/.env', dir);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.CONGRESS_API_KEY;
if (!KEY) throw new Error('Set CONGRESS_API_KEY in apps/web/.env first (DEMO_KEY is too rate limited to sample with).');

const spec = JSON.parse(readFileSync(new URL('congress.json', dir), 'utf8'));
const PER_TEMPLATE = 10; // samples per spec path
const LIST_LIMIT = 100; // items per list sample (more items = more field variety)
const MAX_REQUESTS = 1500;

// Spec path templates -> matchers. Literal segments beat parameters, so
// /member/congress/{congress} wins over /member/{bioguideId}/{x}.
const templates = Object.keys(spec.paths).map((path) => {
  const segs = path.split('/').filter(Boolean);
  return {
    path,
    segs,
    score: segs.filter((s) => !s.startsWith('{')).length,
    samples: [],
  };
});
function templateFor(apiPath) {
  const segs = apiPath.split('/').filter(Boolean);
  const hits = templates.filter((t) => t.segs.length === segs.length && t.segs.every((s, i) => s.startsWith('{') || s === segs[i]));
  // Disambiguate same-shape templates by parameter values.
  const ok = hits.filter((t) =>
    t.segs.every((s, i) => {
      const v = segs[i];
      if (s === '{congress}' || s === '{volumeNumber}' || s === '{issueNumber}' || s === '{year}' || s === '{month}' || s === '{day}' || s === '{session}' || s === '{voteNumber}' || s === '{requirementNumber}' || s === '{treatyNumber}' || s === '{ordinal}') return /^\d+$/.test(v);
      if (s === '{chamber}') return /^(house|senate|joint)$/i.test(v);
      if (s === '{stateCode}') return /^[A-Z]{2}$/.test(v);
      if (s === '{bioguideId}') return /^[A-Z]\d{6}$/.test(v);
      if (s === '{district}') return /^\d+$/.test(v);
      return true;
    }),
  );
  return ok.sort((a, b) => b.score - a.score)[0] || null;
}

// ---------- schema inference ----------

function infer(v) {
  if (v === null) return { nullable: true };
  if (Array.isArray(v)) return { type: 'array', items: v.reduce((acc, x) => merge(acc, infer(x)), null) || {} };
  if (typeof v === 'object') {
    const properties = {};
    for (const [k, x] of Object.entries(v)) properties[k] = infer(x);
    return { type: 'object', properties };
  }
  if (typeof v === 'number') return { type: Number.isInteger(v) ? 'integer' : 'number' };
  return { type: typeof v };
}

const kind = (s) => s.type || (s.oneOf ? 'oneOf' : 'unknown');
function merge(a, b) {
  if (!a) return b;
  if (!b) return a;
  const nullable = a.nullable || b.nullable;
  const strip = (s) => {
    const { nullable: _, ...rest } = s;
    return rest;
  };
  let x = strip(a);
  let y = strip(b);
  let out;
  if (!Object.keys(x).length) out = y;
  else if (!Object.keys(y).length) out = x;
  else if (kind(x) === 'oneOf' || kind(y) === 'oneOf') {
    out = { oneOf: [...(x.oneOf || [x]), ...(y.oneOf || [y])].reduce((list, s) => mergeInto(list, s), []) };
  } else if (x.type === y.type) {
    if (x.type === 'object') {
      const properties = { ...x.properties };
      for (const [k, s] of Object.entries(y.properties || {})) properties[k] = merge(properties[k], s);
      out = { type: 'object', properties };
    } else if (x.type === 'array') out = { type: 'array', items: merge(x.items, y.items) || {} };
    else out = x;
  } else if ((x.type === 'integer' && y.type === 'number') || (x.type === 'number' && y.type === 'integer')) {
    out = { type: 'number' };
  } else {
    out = { oneOf: mergeInto(mergeInto([], x), y) };
  }
  if (out.oneOf?.length === 1) out = out.oneOf[0];
  return nullable ? { ...out, nullable: true } : out;
}
// Add a schema to a oneOf list, merging with a same-typed member.
function mergeInto(list, s) {
  const i = list.findIndex((t) => t.type === s.type || (/^(integer|number)$/.test(t.type) && /^(integer|number)$/.test(s.type)));
  if (i < 0) return [...list, s];
  const next = [...list];
  next[i] = merge(list[i], s);
  return next;
}

// ---------- crawl ----------

const seeds = [
  ...templates.filter((t) => !t.path.includes('{')).map((t) => t.path),
  '/bill/119', '/bill/119/hr', '/bill/118/s', '/law/119', '/law/118/pub', '/law/118/priv',
  '/bill/117/hr/3684', '/bill/119/hr/1', '/bill/118/hr/2882', '/bill/118/sjres/9', '/bill/119/hres/5', '/bill/118/hconres/1',
  '/amendment/119', '/amendment/119/samdt', '/amendment/118/hamdt', '/amendment/117/samdt/2137',
  '/summaries/119', '/summaries/119/hr', '/congress/119', '/congress/current',
  '/member/congress/119', '/member/MI', '/member/MI/10', '/member/congress/118/MI/10', '/member/P000197', '/member/S000148',
  '/house-vote/119', '/house-vote/119/1', '/house-vote/118/2',
  '/house-vote/119/1/100/members', '/house-vote/118/2/50/members', '/house-vote/119/1/200/members',
  '/committee/house', '/committee/senate', '/committee/119', '/committee/119/senate', '/committee/119/house/hsag00',
  '/committee/senate/ssju00', '/committee/house/hsif00', '/committee/house/hsgo00',
  '/committee-report/119', '/committee-report/119/hrpt', '/committee-report/118/srpt', '/committee-report/118/erpt',
  '/committee-print/119', '/committee-print/118/house', '/committee-print/118/senate',
  '/committee-meeting/119', '/committee-meeting/119/house', '/committee-meeting/119/senate',
  '/hearing/119', '/hearing/118/house', '/hearing/118/senate',
  '/congressional-record?y=2024&m=6&d=12',
  '/daily-congressional-record/171', '/bound-congressional-record/2023', '/bound-congressional-record/2023/5', '/bound-congressional-record/2023/5/10',
  '/house-communication/119', '/house-communication/119/ec', '/house-communication/118/pm',
  '/senate-communication/119', '/senate-communication/119/ec', '/senate-communication/118/pom',
  '/house-requirement/8070',
  '/nomination/119', '/nomination/118', '/nomination/118/1064/hearings', '/treaty/119', '/treaty/114', '/treaty/116',
  '/treaty/117/3/committees', '/treaty/116/1/committees',
];

const queue = [...seeds];
const seen = new Set();
let requests = 0;

function apiPathOf(url) {
  const m = String(url).match(/api\.congress\.gov\/v3(\/[^?#]*)(\?[^#]*)?/);
  if (!m) return null;
  const qs = new URLSearchParams(m[2] || '');
  for (const k of ['format', 'api_key']) qs.delete(k);
  const q = qs.toString();
  return m[1].replace(/\/+$/, '') + (q ? '?' + q : '');
}
function collectUrls(v, out) {
  if (Array.isArray(v)) v.forEach((x) => collectUrls(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (typeof x === 'string' && /url/i.test(k)) {
      const p = apiPathOf(x);
      if (p) out.push(p);
    } else collectUrls(x, out);
  }
}

async function fetchJson(apiPath) {
  const [p, q = ''] = apiPath.split('?');
  const qs = new URLSearchParams(q);
  qs.set('format', 'json');
  qs.set('api_key', KEY);
  if (!qs.has('limit')) qs.set('limit', String(LIST_LIMIT));
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.congress.gov/v3${p}?${qs}`, { headers: { Accept: 'application/json' } });
    if (res.ok) return res.json();
    if (res.status === 404 || res.status === 400) return null;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  return null;
}

let inflight = 0;
async function worker() {
  while ((queue.length || inflight) && requests < MAX_REQUESTS) {
    if (!queue.length) {
      // Another worker may still add links; wait for it.
      await new Promise((r) => setTimeout(r, 50));
      continue;
    }
    const apiPath = queue.shift();
    const bare = apiPath.split('?')[0];
    if (seen.has(bare)) continue;
    seen.add(bare);
    const t = templateFor(bare);
    if (!t || t.samples.length >= PER_TEMPLATE) continue;
    requests++;
    inflight++;
    try {
      const body = await fetchJson(apiPath);
      if (!body || typeof body !== 'object') continue;
      t.samples.push({ path: apiPath, schema: infer(body) });
      if (requests % 50 === 0) console.log(`${requests} requests, ${templates.filter((x) => x.samples.length).length}/${templates.length} paths sampled`);
      const urls = [];
      collectUrls(body, urls);
      for (const u of urls) {
        const tt = templateFor(u.split('?')[0]);
        if (tt && tt.samples.length < PER_TEMPLATE && !seen.has(u.split('?')[0])) queue.push(u);
      }
    } finally {
      // Decrement only after queuing links, so idle workers don't quit early.
      inflight--;
    }
  }
}

await Promise.all(Array.from({ length: 4 }, worker));

const observed = {};
for (const t of templates) {
  if (!t.samples.length) continue;
  observed[t.path] = {
    sampledFrom: t.samples.map((s) => s.path),
    schema: t.samples.reduce((acc, s) => merge(acc, s.schema), null),
  };
}
const missing = templates.filter((t) => !t.samples.length).map((t) => t.path);
writeFileSync(new URL('observed.json', dir), JSON.stringify(observed, null, 1) + '\n');
console.log(`Wrote openapi/observed.json: ${Object.keys(observed).length} paths from ${requests} requests.`);
if (missing.length) console.log(`Not sampled (spec schema kept as-is):\n  ${missing.join('\n  ')}`);
