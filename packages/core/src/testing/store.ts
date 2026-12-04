// A real store whose requests are answered from the recorded fixtures (fixtures/upstream),
// as the Go proxy would answer them: /api/cg/<path>?<query> is congress/<path>@<sorted
// query>.json (the naming of fixtures/server/fixture-path.mjs). No fixture: a 404.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setApiOrigin } from '@congress/api/base';
import { vi } from 'vitest';
import { makeStore } from '../store';

const UPSTREAM = new URL('../../../../fixtures/upstream/', import.meta.url);
export const ORIGIN = 'http://fixtures.test';

/** The fixture file for an /api/cg request, relative to fixtures/upstream. */
export function fixtureFileFor(url: URL): string | null {
  const m = url.pathname.match(/^\/api\/cg\/(.+)$/);
  if (!m) return null;
  const q = new URLSearchParams(url.search);
  q.delete('api_key');
  q.delete('format');
  q.sort();
  const qs = q.toString();
  return `congress/${m[1]}${qs ? `@${qs}` : ''}.json`;
}

/** Every URL the store fetched, in order. */
export const requests: string[] = [];

async function fixtureFetch(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input));
  requests.push(url.pathname + url.search);
  const file = fixtureFileFor(url);
  try {
    if (!file) throw new Error('unmapped');
    // As a URL, like the fixture server: %3A in the query names a file with ':'.
    const body = await readFile(fileURLToPath(new URL(file, UPSTREAM)), 'utf8');
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch {
    return new Response(JSON.stringify({ error: `No fixture for ${url.pathname}${url.search}` }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }
}

/** A store on the fixtures. Call in beforeEach; restore with vi.unstubAllGlobals() (done by afterEach in the test). */
export function fixtureStore(demoKey = false) {
  setApiOrigin(ORIGIN);
  vi.stubGlobal('fetch', vi.fn(fixtureFetch));
  requests.length = 0;
  return makeStore({ config: { demoKey } });
}
