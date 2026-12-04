// Records real congress.gov and senate.gov responses into fixtures/upstream/, for the
// fixture server (fixtures/server/server.mjs) that tests and e2e runs use instead of the
// network. The list of requests is fixtures/paths.txt, one per line, written as the fixture
// server sees them: /v3/<congress.gov path>?<query> or /<senate.gov path>. A line ending
// in "+pages" also records the following pages (offset += limit) while the response has
// pagination.next, up to 12 pages. "#" starts a comment.
//
//   CONGRESS_API_KEY=... npm run fixtures:record            (or the key in apps/web/.env)
//   npm run fixtures:record -- --force                       re-record everything
//   npm run fixtures:record -- --only bill/118/hr/2882       lines containing the text
//   npm run fixtures:record -- --misses fixtures.log         add the fixture server's
//                                                            "miss" lines to paths.txt first
//
// Existing files are kept unless --force. File names are fixtureFile() in
// fixtures/server/fixture-path.mjs; api_key is stripped from stored bodies. A 404 upstream
// is stored as <file>.404 and replayed as one. Requests are paced at 4 a second (the
// key allows 5,000 an hour).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureFile, stripKey, UPSTREAM } from '../../../fixtures/server/fixture-path.mjs';

const dir = new URL('.', import.meta.url);
const envFile = new URL('../../../apps/web/.env', dir);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.CONGRESS_API_KEY;
const CONGRESS = 'https://api.congress.gov';
const SENATE = 'https://www.senate.gov';
const MAX_PAGES = 12;
const listFile = new URL('../../../fixtures/paths.txt', dir);

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const force = flag('--force');
const only = opt('--only');

// --misses: append the fixture server's logged misses to paths.txt.
const missLog = opt('--misses');
if (missLog) {
  const known = new Set(readFileSync(listFile, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').replace(/\s+\+pages$/, '').trim()));
  const add = [];
  for (const line of readFileSync(missLog, 'utf8').split('\n')) {
    const m = line.match(/\bmiss GET (\S+)/);
    if (!m) continue;
    const u = new URL(m[1].replace(/^\/slow\/\d+/, ''), 'http://x');
    u.searchParams.delete('api_key');
    u.searchParams.delete('format');
    u.searchParams.sort();
    const p = u.pathname + u.search;
    if (!known.has(p)) known.add(p), add.push(p);
  }
  if (add.length) writeFileSync(listFile, readFileSync(listFile, 'utf8').replace(/\n*$/, '\n') + `\n# Misses the fixture server logged\n${add.join('\n')}\n`);
  console.log(`Added ${add.length} paths from ${missLog}.`);
}

const lines = readFileSync(listFile, 'utf8')
  .split('\n')
  .map((l) => l.replace(/#.*/, '').trim())
  .filter(Boolean)
  .filter((l) => !only || l.includes(only));

let last = 0;
async function pace() {
  const wait = last + 250 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
}

// Fetch one request; returns { status, text } (status 200 or 404).
async function fetchUpstream(path) {
  const u = new URL(path, 'http://x');
  const isCongress = u.pathname.startsWith('/v3/');
  if (isCongress && !KEY) throw new Error('Set CONGRESS_API_KEY (environment or apps/web/.env) to record congress.gov fixtures.');
  const q = new URLSearchParams(u.search);
  if (isCongress) {
    q.set('format', 'json');
    q.set('api_key', KEY);
  }
  const url = `${isCongress ? CONGRESS : SENATE}${u.pathname}${q.size ? `?${q}` : ''}`;
  for (let attempt = 0; ; attempt++) {
    await pace();
    const res = await fetch(url, { headers: isCongress ? { Accept: 'application/json' } : { 'User-Agent': 'Mozilla/5.0 (congress-tracker fixtures)' } });
    const text = await res.text();
    if (res.ok || res.status === 404) return { status: res.status, text: stripKey(text) };
    if (attempt >= 3) throw new Error(`${res.status} for ${path}`);
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
}

function save(file, text) {
  const target = new URL(file, UPSTREAM);
  mkdirSync(dirname(fileURLToPath(target)), { recursive: true });
  writeFileSync(target, text);
}

const have = (file) => existsSync(new URL(file, UPSTREAM)) || existsSync(new URL(`${file}.404`, UPSTREAM));
let fetched = 0;
let failed = 0;

async function record(path) {
  const u = new URL(path, 'http://x');
  const file = fixtureFile(u.pathname, u.search);
  if (!file) throw new Error(`Can't name a fixture for ${path}`);
  if (!force && have(file)) return existsSync(new URL(file, UPSTREAM)) ? readFileSync(new URL(file, UPSTREAM), 'utf8') : null;
  const { status, text } = await fetchUpstream(path);
  fetched++;
  if (status === 404) {
    save(`${file}.404`, text);
    console.log(`404  ${path}`);
    return null;
  }
  if (file.endsWith('.json')) JSON.parse(text);
  save(file, text);
  if (fetched % 25 === 0) console.log(`${fetched} fetched…`);
  return text;
}

for (const line of lines) {
  const pages = /\s\+pages$/.test(line);
  let path = line.replace(/\s+\+pages$/, '');
  for (let p = 0; p < (pages ? MAX_PAGES : 1); p++) {
    let text;
    try {
      text = await record(path);
    } catch (e) {
      failed++;
      console.error(`FAIL ${path}: ${e.message}`);
      break;
    }
    if (!pages || !text || !JSON.parse(text).pagination?.next) break;
    const u = new URL(path, 'http://x');
    const limit = Number(u.searchParams.get('limit') || 20);
    u.searchParams.set('offset', String(Number(u.searchParams.get('offset') || 0) + limit));
    u.searchParams.sort();
    path = u.pathname + u.search;
  }
}
console.log(`Done: ${lines.length} lines, ${fetched} fetched, ${failed} failed.`);
if (failed) process.exitCode = 1;
