import { describe, expect, jest, test } from '@jest/globals';
import { admit, CLIENT_STATS_EVERY, clientAddr, clientId, countRequest, limitFromEnv, parseTrusted, resetLimits, take, Visitor, visitorKey } from './limit';
import { serverTest } from './testkit';

serverTest();

const setLimits = (env: Record<string, string>) => {
  Object.assign(process.env, env);
  resetLimits();
};
const xff = (...v: string[]) => new Headers(v.length ? { 'X-Forwarded-For': v.join(', ') } : {});

test('take: starts full, refills evenly, never past the burst', () => {
  const l = { rate: 1, burst: 2 }; // a token a second
  const b = { tokens: 0, at: 0 };
  expect(take(b, 10_000, l)).toBe(0);
  expect(take(b, 10_000, l)).toBe(0);
  expect(take(b, 10_000, l)).toBe(1000);
  // Half a second later: half a token.
  expect(take(b, 10_500, l)).toBe(500);
  expect(take(b, 100_000, l)).toBe(0);
  expect(b.tokens).toBe(1);
});

describe('limitFromEnv', () => {
  test.each([
    [undefined, 600, false],
    ['', 600, false],
    ['  ', 600, false],
    ['10', 10, false],
    [' 10 ', 10, false],
    ['0', 0, false],
    ['abc', 600, true],
    ['-5', 600, true],
    ['1.5', 600, true],
  ])('%j', (v, n, warned) => {
    if (v === undefined) delete process.env.X_LIMIT;
    else process.env.X_LIMIT = v;
    expect(limitFromEnv('X_LIMIT', 600, 60)).toEqual({ rate: n / 60, burst: n });
    expect((console.warn as jest.Mock).mock.calls.length).toBe(warned ? 1 : 0);
    delete process.env.X_LIMIT;
  });
});

describe('parseTrusted', () => {
  test('defaults to loopback', () => {
    const l = parseTrusted('');
    expect(l.check('127.0.0.9', 'ipv4')).toBe(true);
    expect(l.check('::1', 'ipv6')).toBe(true);
    expect(l.check('10.0.0.1', 'ipv4')).toBe(false);
  });

  test('IPs and CIDRs, ignoring junk', () => {
    const l = parseTrusted(' 10.0.0.0/8, 2001:db8::/32 ,192.0.2.1,2001:db9::5,::ffff:198.51.100.1,, junk, 10.0.0.0/33, 1.2.3.4/x, 1.2.3.4/8/9');
    expect(l.check('10.9.9.9', 'ipv4')).toBe(true);
    expect(l.check('2001:db8:1::5', 'ipv6')).toBe(true);
    expect(l.check('192.0.2.1', 'ipv4')).toBe(true);
    expect(l.check('192.0.2.2', 'ipv4')).toBe(false);
    expect(l.check('2001:db9::5', 'ipv6')).toBe(true);
    expect(l.check('2001:db9::6', 'ipv6')).toBe(false);
    expect(l.check('198.51.100.1', 'ipv4')).toBe(true);
    expect(l.check('127.0.0.1', 'ipv4')).toBe(false);
    expect(console.warn).toHaveBeenCalledTimes(4);
  });
});

describe('clientAddr', () => {
  test.each([
    ['no header', xff(), ''],
    ['one hop', xff('198.51.100.7'), '198.51.100.7'],
    ['client-supplied hops are skipped from the right', xff('1.2.3.4', '198.51.100.7'), '198.51.100.7'],
    ['trusted hops are skipped', xff('198.51.100.7', '127.0.0.2', '::1'), '198.51.100.7'],
    ['all trusted', xff('127.0.0.2', '127.0.0.3'), '127.0.0.2'],
    ['garbage stops the walk', xff('198.51.100.7', 'junk', '127.0.0.2'), '127.0.0.2'],
    ['garbage only', xff('junk'), ''],
    ['mapped hop', xff('::ffff:198.51.100.7'), '198.51.100.7'],
    ['IPv6', xff('2001:db8::1'), '2001:db8::1'],
  ])('%s', (_, h, want) => expect(clientAddr(h)).toBe(want));

  test('API_TRUSTED_PROXIES', () => {
    setLimits({ API_TRUSTED_PROXIES: '10.0.0.0/8' });
    expect(clientAddr(xff('198.51.100.7', '10.0.0.2', '10.0.0.3'))).toBe('198.51.100.7');
    expect(clientAddr(xff('198.51.100.7', '127.0.0.1'))).toBe('127.0.0.1');
  });
});

test.each([
  ['', 'unknown'],
  ['203.0.113.5', '203.0.113.5'],
  ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
  ['2001:db8::1', '2001:db8:0:0::/64'],
  ['::1', '0:0:0:0::/64'],
  ['fe80::1%eth0', 'fe80:0:0:0::/64'],
  ['::ffff:0:1.2.3.4', '0:0:0:0::/64'],
  ['1:2:3:4::5.6.7.8', '1:2:3:4::/64'],
])('visitorKey(%j)', (a, key) => expect(visitorKey(a)).toBe(key));

test.each([
  [null, ''],
  [' mobile/1.0.0 ', 'mobile/1.0.0'],
  ['a b<c>"d', 'abcd'],
  ['x'.repeat(50), 'x'.repeat(40)],
])('clientId(%j)', (h, want) => expect(clientId(h)).toBe(want));

describe('admit', () => {
  test('one request token per address', () => {
    setLimits({ API_RATE_LIMIT: '2' });
    const h = xff('198.51.100.7');
    expect(admit(h).error).toBeUndefined();
    expect(admit(h).error).toBeUndefined();
    const { visitor, error } = admit(h);
    expect(visitor.key).toBe('198.51.100.7');
    expect(error).toMatchObject({ status: 429, retryAfter: '30' });
    // Another address has its own bucket.
    expect(admit(xff('198.51.100.8')).error).toBeUndefined();
  });

  test('off', () => {
    for (let i = 0; i < 5; i++) expect(admit(xff()).error).toBeUndefined();
  });
});

describe('upstream tokens', () => {
  test('per address, logged once a minute per visitor', () => {
    jest.useFakeTimers({ now: 1e9 });
    setLimits({ API_UPSTREAM_LIMIT: '1' });
    const v = new Visitor('a', 'mobile/1');
    v.upstream();
    expect(() => v.upstream()).toThrow('Rate limit hit: too many uncached requests from this address (try again in 3600s).');
    expect(() => v.upstream()).toThrow();
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith('rate limit: a (mobile/1): too many uncached requests from this address; retry in 3600s');
    jest.setSystemTime(1e9 + 61e3);
    expect(() => v.upstream()).toThrow('try again in 3539s');
    expect(console.warn).toHaveBeenCalledTimes(2);
    expect(v.upstreamCount).toBe(4);
  });

  test('with no per-address limit only the total counts', () => {
    setLimits({ API_UPSTREAM_LIMIT_TOTAL: '1' });
    new Visitor('a', '').upstream();
    expect(() => new Visitor('b', '').upstream()).toThrow("Rate limit hit: the server's hourly budget of congress.gov requests is spent (try again in 3600s).");
  });

  test('a refusal by the total gives the per-address token back', () => {
    setLimits({ API_UPSTREAM_LIMIT: '2', API_UPSTREAM_LIMIT_TOTAL: '1' });
    new Visitor('b', '').upstream();
    const a = new Visitor('a', '');
    expect(() => a.upstream()).toThrow(/hourly budget/);
    // Its own bucket still has both tokens: the next refusal is the total's again.
    expect(() => a.upstream()).toThrow(/hourly budget/);
  });

  test('the request bucket leaves the upstream ones alone', () => {
    setLimits({ API_RATE_LIMIT: '1', API_UPSTREAM_LIMIT: '1', API_UPSTREAM_LIMIT_TOTAL: '1' });
    const { visitor } = admit(xff('198.51.100.7'));
    expect(admit(xff('198.51.100.7')).error).toBeDefined();
    expect(() => visitor.upstream()).not.toThrow();
  });
});

test('sweep forgets refilled visitors, at most once a minute', () => {
  jest.useFakeTimers({ now: 1e9 });
  setLimits({ API_RATE_LIMIT: '1', API_UPSTREAM_LIMIT: '5' });
  expect(admit(xff('198.51.100.7')).error).toBeUndefined();
  new Visitor('u', '').upstream(); // its upstream bucket isn't full for a while
  jest.setSystemTime(1e9 + 30e3);
  expect(admit(xff('198.51.100.7')).error).toBeDefined(); // not swept yet: half a token
  jest.setSystemTime(1e9 + 120e3);
  expect(admit(xff('198.51.100.7')).error).toBeUndefined(); // swept (or refilled)
  jest.setSystemTime(1e9 + 130e3);
  expect(admit(xff('198.51.100.7')).error).toBeDefined();
});

describe('client stats', () => {
  test('logged every 10 minutes, per client, then reset', () => {
    jest.useFakeTimers({ now: 1e9 });
    resetLimits();
    const web = new Visitor('a', '');
    web.upstreamCount = 2;
    countRequest(web);
    setLimits({ API_UPSTREAM_LIMIT: '0', API_UPSTREAM_LIMIT_TOTAL: '1' });
    jest.setSystemTime(1e9); // resetLimits restarted the window
    new Visitor('b', 'mobile/1').upstream();
    const app = new Visitor('c', 'mobile/1');
    expect(() => app.upstream()).toThrow();
    countRequest(app);
    expect(console.log).not.toHaveBeenCalled();
    jest.setSystemTime(1e9 + CLIENT_STATS_EVERY);
    countRequest(new Visitor('a', ''));
    expect(console.log).toHaveBeenCalledWith('api clients, last 600s: mobile/1=1 (upstream 1, limited 1), web=1 (upstream 0, limited 0)');
    jest.setSystemTime(1e9 + CLIENT_STATS_EVERY + 1);
    countRequest(new Visitor('a', ''));
    expect(console.log).toHaveBeenCalledTimes(1);
  });

  test('past 50 client IDs, new ones count as "other"', () => {
    jest.useFakeTimers({ now: 1e9 });
    resetLimits();
    for (let i = 0; i < 52; i++) countRequest(new Visitor('a', `app${i}`));
    jest.setSystemTime(1e9 + CLIENT_STATS_EVERY);
    countRequest(new Visitor('a', 'app0'));
    const line = (console.log as jest.Mock).mock.calls[0][0] as string;
    expect(line).toContain('other=2 (upstream 0, limited 0)');
    expect(line).toContain('app0=2');
    expect(line).not.toContain('app51');
  });
});
