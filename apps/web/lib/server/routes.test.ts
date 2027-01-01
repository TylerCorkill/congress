import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DAY, readCached } from './cache';
import { resetLimits } from './limit';
import { configGET, fingerprintGET, proxyGET, senateVoteGET, senateVoteListGET } from './routes';
import { jsonResponse, read, req, serverTest, stubFetch } from './testkit';

serverTest();

const fixture = (name: string) => readFileSync(path.join(__dirname, 'testdata', name), 'utf8');

describe('proxyGET', () => {
  test('proxies, caches, and passes the fetch time on', async () => {
    const calls = stubFetch(() => jsonResponse({ bills: [] }));
    const r = await read(await proxyGET(req('/api/cg/bill/119?limit=5&api_key=evil'), ['bill', '119']));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ bills: [] });
    expect(r.header('X-Cache-TTL')).toBe('1800');
    expect(Number(r.header('X-Fetched-At'))).toBeGreaterThan(0);
    expect(calls[0].url).toBe('https://api.congress.gov/v3/bill/119?format=json&limit=5&api_key=test-key');
    await proxyGET(req('/api/cg/bill/119?limit=5'), ['bill', '119']);
    expect(calls).toHaveLength(1);
  });

  test('?fresh=1 and Cache-Control: no-cache skip the cache', async () => {
    const calls = stubFetch(() => jsonResponse({}));
    await proxyGET(req('/api/cg/bill'), ['bill']);
    await proxyGET(req('/api/cg/bill?fresh=1'), ['bill']);
    await proxyGET(req('/api/cg/bill', { 'Cache-Control': 'No-Cache' }), ['bill']);
    await proxyGET(req('/api/cg/bill', { 'Cache-Control': 'max-age=0' }), ['bill']);
    expect(calls).toHaveLength(3);
  });

  test('refuses other paths', async () => {
    const r = await read(await proxyGET(req('/api/cg/x'), ['secrets']));
    expect([r.status, r.body]).toEqual([400, { error: 'Endpoint not allowed' }]);
  });

  test('passes an upstream status and Retry-After on', async () => {
    stubFetch(() => new Response('', { status: 429, headers: { 'Retry-After': '30' } }));
    const r = await read(await proxyGET(req('/api/cg/bill'), ['bill']));
    expect([r.status, r.header('Retry-After'), r.body]).toEqual([429, '30', { error: 'Rate limit hit (try again shortly).' }]);
  });
});

test('configGET', async () => {
  expect((await read(await configGET(req('/api/config')))).body).toEqual({ demoKey: false });
  delete process.env.CONGRESS_API_KEY;
  expect((await read(await configGET(req('/api/config')))).body).toEqual({ demoKey: true });
});

describe('fingerprintGET', () => {
  test('checks the Congress', async () => {
    jest.useFakeTimers({ now: new Date('2026-06-01T00:00:00Z'), doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    const keep = jest.fn();
    expect((await fingerprintGET(req('/'), 'x', keep)).status).toBe(400);
    const r = await read(await fingerprintGET(req('/'), '92', keep));
    expect([r.status, r.body]).toEqual([404, { error: 'No fingerprint for Congress 92: they run from the 93rd to the current one' }]);
    expect((await fingerprintGET(req('/'), '120', keep)).status).toBe(404);
    expect(keep).not.toHaveBeenCalled();
  });

  test('202 while building; ?fresh=1 rebuilds, Cache-Control does not', async () => {
    stubFetch(() => jsonResponse({ members: [] }));
    const kept: Promise<unknown>[] = [];
    const keep = (p: Promise<unknown>) => void kept.push(p);
    const r = await read(await fingerprintGET(req('/'), '119', keep));
    expect([r.status, r.body]).toEqual([202, { building: true, done: 0, total: 0 }]);
    await kept[0];
    expect((await fingerprintGET(req('/', { 'Cache-Control': 'no-cache' }), '119', keep)).status).toBe(200);
    expect((await fingerprintGET(req('/?fresh=1'), '119', keep)).status).toBe(202);
    await kept[1];
  });
});

describe('senateVoteGET', () => {
  const p = { congress: '119', session: '1', roll: '12' };

  test('parses and caches for 30 days under v3', async () => {
    const calls = stubFetch(() => new Response(fixture('vote_detail.xml')));
    const r = await read(await senateVoteGET(req('/'), p));
    expect(r.body).toMatchObject({ chamber: 'Senate', roll: 12, majority: '1/2' });
    expect(r.header('X-Cache-TTL')).toBe(String(30 * 86400));
    await senateVoteGET(req('/'), p);
    expect(calls).toHaveLength(1);
    expect((await readCached('vote/senate/v4/119/1/12', 30 * DAY))?.body).toMatchObject({ resultShort: 'Nomination Confirmed' });
    expect(await readCached('vote/senate/v2/119/1/12', 30 * DAY)).toBeNull();
  });

  test('bad numbers, upstream failures and the upstream limit', async () => {
    expect((await senateVoteGET(req('/'), { ...p, roll: '0' })).status).toBe(400);
    expect((await senateVoteGET(req('/'), { ...p, session: 'x' })).status).toBe(400);
    stubFetch(() => new Response('', { status: 404 }));
    expect((await senateVoteGET(req('/'), p)).status).toBe(404);
    process.env.API_UPSTREAM_LIMIT_TOTAL = '1';
    resetLimits();
    await senateVoteGET(req('/'), p);
    const r = await read(await senateVoteGET(req('/'), p));
    expect(r.status).toBe(429);
  });
});

describe('senateVoteListGET', () => {
  test('parses, caches for an hour, ?fresh=1 refetches', async () => {
    const calls = stubFetch(() => new Response(fixture('vote_list.xml')));
    const r = await read(await senateVoteListGET(req('/'), { congress: '119', session: '1' }));
    expect(r.body.votes).toHaveLength(4);
    expect(r.header('X-Cache-TTL')).toBe('3600');
    await senateVoteListGET(req('/'), { congress: '119', session: '1' });
    await senateVoteListGET(req('/?fresh=1'), { congress: '119', session: '1' });
    expect(calls).toHaveLength(2);
  });

  test('bad numbers', async () => {
    expect((await senateVoteListGET(req('/'), { congress: '-1', session: '1' })).status).toBe(400);
  });
});
