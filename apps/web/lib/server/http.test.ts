import { describe, expect, test } from '@jest/globals';
import { errorResponse, handle, HttpError, int, serve } from './http';
import { resetLimits } from './limit';
import { read, req, serverTest } from './testkit';

serverTest();

describe('handle', () => {
  test('sends a value as JSON, not cached, without HTML escaping', async () => {
    const r = await read(await handle(async () => ({ a: '<b>&' })));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ a: '<b>&' });
    expect(r.header('Cache-Control')).toBe('no-store');
    expect(r.header('Content-Type')).toBe('application/json');
    expect(r.header('X-Fetched-At')).toBeNull();
  });

  test('sends a Fetched body with its time and TTL', async () => {
    const r = await read(await handle(async () => ({ kind: 'fetched', body: [1], at: 1700000000123, ttl: 90_500 })));
    expect(r.body).toEqual([1]);
    expect(r.header('X-Fetched-At')).toBe('1700000000123');
    expect(r.header('X-Cache-TTL')).toBe('90');
  });

  test('sends a pending fingerprint with 202', async () => {
    const r = await read(await handle(async () => ({ building: true, done: 1, total: 2 })));
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ building: true, done: 1, total: 2 });
  });

  test.each([
    ['an HttpError', new HttpError(404, 'Not here'), 404, 'Not here', null, false],
    ['a Retry-After', new HttpError(429, 'Slow down', '7'), 429, 'Slow down', '7', false],
    ['a plain error, as a 500', new Error('kaboom'), 500, 'kaboom', null, true],
    ['a thrown string', 'oops', 500, 'oops', null, true],
    ['a 5xx HttpError', new HttpError(502, 'Bad gateway'), 502, 'Bad gateway', null, true],
  ])('turns %s into {error}', async (_, err, status, msg, retry, logged) => {
    const r = await read(await handle(() => Promise.reject(err)));
    expect(r.status).toBe(status);
    expect(r.body).toEqual({ error: msg });
    expect(r.header('Retry-After')).toBe(retry);
    expect(r.header('Cache-Control')).toBeNull();
    expect(jestConsoleErrorCalls()).toBe(logged ? 1 : 0);
  });

  test('errorResponse', async () => {
    expect((await errorResponse(new HttpError(404, 'x')).json())).toEqual({ error: 'x' });
  });
});

const jestConsoleErrorCalls = () => (console.error as unknown as { mock: { calls: unknown[] } }).mock.calls.length;

describe('serve', () => {
  test('passes fn the visitor and counts it', async () => {
    let label = '';
    const res = await serve(req('/api/x', { 'X-Congress-Client': 'mobile/1.0.0' }), async (v) => {
      label = v.label;
      return { ok: true };
    });
    expect(res.status).toBe(200);
    expect(label).toBe('mobile/1.0.0');
  });

  test('over the request limit: 429 with Retry-After, and fn is not called', async () => {
    process.env.API_RATE_LIMIT = '1';
    resetLimits();
    let calls = 0;
    const fn = async () => ++calls;
    expect((await serve(req('/'), fn)).status).toBe(200);
    const r = await read(await serve(req('/'), fn));
    expect(r.status).toBe(429);
    expect(r.header('Retry-After')).toBe('60');
    expect(r.body.error).toBe('Rate limit hit: too many requests from this address (try again in 60s).');
    expect(calls).toBe(1);
  });
});

describe('int', () => {
  test.each([
    ['119', 119], [' 7 ', 7], ['1e2', 100], ['17.0', 17], ['0x11', 17], ['0X11', 17], ['0b101', 5], ['0o17', 15], ['9007199254740992', 2 ** 53],
  ])('%j is %d', (s, n) => expect(int(s)).toBe(n));

  test.each(['9007199254740994', '0', '', '-1', '1.5', 'abc', 'NaN', 'Infinity', '1e999', '0x', '0xZZ', '0x_1'])('%j is a 400', (s) => {
    expect(() => int(s)).toThrow(new HttpError(400, `Invalid number: ${s}`));
    try {
      int(s);
    } catch (e) {
      expect((e as HttpError).status).toBe(400);
    }
  });
});
