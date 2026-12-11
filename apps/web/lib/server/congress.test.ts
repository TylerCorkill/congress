import { describe, expect, test } from '@jest/globals';
import { readdir } from 'node:fs/promises';
import { apiKey, cacheQuery, causeOf, checkPath, congressApi, congressApiWith, isDemoKey, parseQuery, upstreamMessage } from './congress';
import { HttpError } from './errors';
import { resetLimits, Visitor } from './limit';
import { jsonResponse, serverTest, stubFetch } from './testkit';

const t = serverTest();

describe('checkPath', () => {
  test.each([
    [['bill', '119', 'hr', '1'], 'bill/119/hr/1'],
    [['member', 'A000.1'], 'member/A000.1'],
    [['bill', '_x'], 'bill/_x'],
  ])('allows %j', (segs, p) => expect(checkPath(segs)).toBe(p));

  test.each([[[]], [['secrets', '1']], [['bill', '..', 'member']], [['bill', 'a..b']], [['bill', '.env']], [['bill', '']], [['bill', 'a/b']], [['bill', 'a b']]])(
    'refuses %j',
    (segs) => expect(() => checkPath(segs)).toThrow(new HttpError(400, 'Endpoint not allowed')),
  );
});

test('apiKey and isDemoKey', () => {
  expect(apiKey()).toBe('test-key');
  expect(isDemoKey()).toBe(false);
  delete process.env.CONGRESS_API_KEY;
  expect(apiKey()).toBe('DEMO_KEY');
  expect(isDemoKey()).toBe(true);
});

describe('parseQuery', () => {
  test.each([
    ['', {}],
    ['?a=1&b=2', { a: '1', b: '2' }],
    ['a=1&a=2', { a: '2' }],
    ['&&a=1&', { a: '1' }],
    ['a', { a: '' }],
    ['a=b=c', { a: 'b=c' }],
    ['q=a+b%20c', { q: 'a b c' }],
    ['a=%zz&b=%4', { a: '%zz', b: '%4' }],
    ['a=%e2%82%ac', { a: '€' }],
    ['a=1;b=2', { a: '1;b=2' }],
  ])('%j', (q, want) => expect(parseQuery(q)).toEqual(want));
});

describe('cacheQuery', () => {
  test.each([
    [{}, 'format=json'],
    [{ b: '2', a: '1', C: '3' }, 'C=3&a=1&b=2&format=json'],
    [{ q: 'a b*c-d.e_f~' }, 'format=json&q=a+b*c-d.e_f%7E'],
    [{ q: 'é€' }, 'format=json&q=%C3%A9%E2%82%AC'],
    [{ 'a&b': 'c=d/e?' }, 'a%26b=c%3Dd%2Fe%3F&format=json'],
    [{ format: 'xml', api_key: 'x', fresh: '1', limit: '5' }, 'format=json&limit=5'],
    // URLSearchParams.sort orders by UTF-16 code unit: an astral character sorts before U+FF5E.
    [{ '～': '1', '😀': '2' }, 'format=json&%F0%9F%98%80=2&%EF%BD%9E=1'],
  ])('%j', (params, want) => expect(cacheQuery(params)).toBe(want));
});

describe('upstreamMessage', () => {
  test.each([
    ['{"error":{"message":"No bill"}}', 'No bill'],
    ['{"error":"Bad thing"}', 'Bad thing'],
    ['{"error":{"code":3}}', '{"code":3}'],
    ['{"error":{"message":""}}', '{"message":""}'],
    ['{"error":""}', '{"error":""}'],
    ['{"other":1}', '{"other":1}'],
    ['null', 'null'],
    ['plain text', 'plain text'],
    ['x'.repeat(400), 'x'.repeat(300)],
  ])('%j', (text, want) => expect(upstreamMessage(500, text)).toBe(want));

  test('429, with and without a real key', () => {
    expect(upstreamMessage(429, '')).toBe('Rate limit hit (try again shortly).');
    delete process.env.CONGRESS_API_KEY;
    expect(upstreamMessage(429, '')).toMatch(/DEMO_KEY allows/);
  });
});

test('causeOf', () => {
  expect(causeOf(new TypeError('fetch failed', { cause: new Error('ECONNREFUSED') }))).toBe('ECONNREFUSED');
  expect(causeOf(new Error('plain'))).toBe('plain');
  expect(causeOf('text')).toBe('text');
});

describe('congressApi', () => {
  test('fetches with the key and format=json, caches under the key-less query', async () => {
    const calls = stubFetch(() => jsonResponse({ bill: { number: '1' } }));
    const v = new Visitor('k', '');
    const f = await congressApi(v, 'bill/119/hr/1', { b: '2', api_key: 'evil', fresh: '1' }, false);
    expect(f.body).toEqual({ bill: { number: '1' } });
    expect(f.ttl).toBe(30 * 60e3);
    expect(calls[0].url).toBe('https://api.congress.gov/v3/bill/119/hr/1?b=2&format=json&api_key=test-key');
    expect(calls[0].init?.headers).toEqual({ Accept: 'application/json' });
    expect(v.upstreamCount).toBe(1);
    // Cached: no second fetch, no upstream token.
    await congressApi(v, 'bill/119/hr/1', { b: '2' }, false);
    expect(calls).toHaveLength(1);
    expect(v.upstreamCount).toBe(1);
    // fresh refetches.
    await congressApi(v, 'bill/119/hr/1', { b: '2' }, true);
    expect(calls).toHaveLength(2);
  });

  test('escapes the key', async () => {
    process.env.CONGRESS_API_KEY = 'a b&c';
    const calls = stubFetch(() => jsonResponse({}));
    await congressApiWith('bill', {}, false);
    expect(calls[0].url).toBe('https://api.congress.gov/v3/bill?format=json&api_key=a%20b%26c');
  });

  test('an upstream error keeps its status and Retry-After, and is not cached', async () => {
    stubFetch(() => jsonResponse({ error: { message: 'Not found' } }, 404));
    await expect(congressApiWith('bill/1', {}, false)).rejects.toEqual(new HttpError(404, 'Not found'));
    stubFetch(() => new Response('slow', { status: 429, headers: { 'Retry-After': '12' } }));
    const err = (await congressApiWith('bill/1', {}, false).catch((e) => e)) as HttpError;
    expect([err.status, err.retryAfter]).toEqual([429, '12']);
    stubFetch(() => new Response('x', { status: 500 }));
    expect(((await congressApiWith('bill/1', {}, false).catch((e) => e)) as HttpError).retryAfter).toBe('');
    expect(await readdir(t.dir())).toEqual([]);
  });

  test('invalid JSON is a 500', async () => {
    stubFetch(() => new Response('<xml/>'));
    await expect(congressApiWith('bill/1', {}, false)).rejects.toThrow('api.congress.gov returned invalid JSON for bill/1');
  });

  test('a network failure leaves the URL (and key) out', async () => {
    stubFetch(() => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND api.congress.gov') });
    });
    const err = (await congressApiWith('bill/1', {}, false).catch((e) => e)) as Error;
    expect(err.message).toBe('fetch failed: getaddrinfo ENOTFOUND api.congress.gov');
    expect(err.message).not.toContain('test-key');
  });

  test('before runs only for upstream fetches, and its error stops the fetch', async () => {
    const calls = stubFetch(() => jsonResponse({}));
    process.env.API_UPSTREAM_LIMIT = '1';
    resetLimits();
    const v = new Visitor('k', '');
    await congressApi(v, 'bill/1', {}, false);
    await expect(congressApi(v, 'bill/2', {}, false)).rejects.toMatchObject({ status: 429 });
    expect(calls).toHaveLength(1);
  });
});
