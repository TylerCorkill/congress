import { describe, expect, jest, test } from '@jest/globals';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cacheDir, cached, DAY, HOUR, MINUTE, readCached, ttlFor } from './cache';
import { serverTest } from './testkit';

const t = serverTest();
const fileOf = (key: string) => path.join(t.dir(), createHash('sha1').update(key).digest('hex') + '.json');

describe('ttlFor', () => {
  test.each([
    ['fingerprint/v3/119', DAY],
    ['fingerprint/v3/120', DAY],
    ['fingerprint/v3/118', 30 * DAY],
    ['fingerprint/v3/93', 30 * DAY],
    ['titles/v1/119', DAY],
    ['titles/v1/118', 30 * DAY],
    ['member/A000001', DAY],
    ['member', DAY],
    ['congress/119', 7 * DAY],
    ['house-vote/119/1/5', 30 * DAY],
    ['house-vote/119/1/5/members', 30 * DAY],
    ['house-vote/119/1', 30 * MINUTE],
    ['house-vote/119/1/5/other', 30 * MINUTE],
    ['daily-congressional-record/171/100', 7 * DAY],
    ['daily-congressional-record/171', 30 * MINUTE],
    ['bill/119/hr/1', 30 * MINUTE],
    ['', 30 * MINUTE],
  ])('%j', (p, ttl) => {
    jest.useFakeTimers({ now: new Date('2026-06-01T00:00:00Z') }); // the 119th Congress
    expect(ttlFor(p)).toBe(ttl);
  });
});

test('a fingerprint keeps its short life until the next Congress starts', () => {
  jest.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z') });
  expect(ttlFor('fingerprint/v3/119')).toBe(DAY);
  jest.setSystemTime(new Date('2027-01-03T17:00:00Z'));
  expect(ttlFor('fingerprint/v3/119')).toBe(30 * DAY);
});

test('a list built before its Congress ended keeps its short life after it', () => {
  jest.useFakeTimers({ now: new Date('2027-01-20T12:00:00Z') });
  for (const key of ['fingerprint/v3/119', 'titles/v1/119']) {
    expect(ttlFor(key, Date.parse('2027-01-02T12:00:00Z'))).toBe(DAY);
    expect(ttlFor(key, Date.parse('2027-01-03T17:00:00Z'))).toBe(30 * DAY);
  }
});

describe('cacheDir', () => {
  test('CONGRESS_CACHE_DIR, else the temp dir on Vercel, else .next/cache', () => {
    expect(cacheDir()).toBe(t.dir());
    delete process.env.CONGRESS_CACHE_DIR;
    expect(cacheDir()).toBe(path.join('.next', 'cache', 'congress-api'));
    process.env.VERCEL = '1';
    expect(cacheDir()).toBe(path.join(tmpdir(), 'congress-api'));
  });
});

describe('cached', () => {
  test('stores {t, key, body} under sha1(key), and serves it until it expires', async () => {
    jest.useFakeTimers({ now: 1_000_000, doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    let n = 0;
    const produce = async () => ({ n: ++n });
    expect(await cached('k', HOUR, false, produce)).toEqual({ kind: 'fetched', body: { n: 1 }, at: 1_000_000, ttl: HOUR });
    expect(JSON.parse(await readFile(fileOf('k'), 'utf8'))).toEqual({ t: 1_000_000, key: 'k', body: { n: 1 } });

    // A hit keeps the time it was fetched.
    jest.setSystemTime(1_000_000 + HOUR - 1);
    expect(await cached('k', HOUR, false, produce)).toEqual({ kind: 'fetched', body: { n: 1 }, at: 1_000_000, ttl: HOUR });
    // fresh skips the cache and rewrites it.
    expect((await cached('k', HOUR, true, produce)).body).toEqual({ n: 2 });
    // Expired.
    jest.setSystemTime(1_000_000 + 3 * HOUR);
    expect((await cached('k', HOUR, false, produce)).body).toEqual({ n: 3 });
    // A longer TTL on the same entry keeps it.
    jest.setSystemTime(1_000_000 + 5 * HOUR);
    expect((await cached('k', DAY, false, produce)).body).toEqual({ n: 3 });
    expect(await readdir(t.dir())).toHaveLength(1); // no temporary files left
  });

  test('a producer error is passed on and nothing is stored', async () => {
    await expect(cached('k', HOUR, false, () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await readdir(t.dir())).toEqual([]);
  });

  test('a failed write still serves the body, logs, and leaves no temporary file', async () => {
    await mkdir(fileOf('k')); // a directory where the file goes: the rename fails
    expect((await cached('k', HOUR, false, async () => 'v')).body).toBe('v');
    expect(console.error).toHaveBeenCalledWith('cache write k:', expect.objectContaining({ code: 'EISDIR' }));
    expect((await readdir(t.dir())).filter((f) => f.startsWith('.tmp'))).toEqual([]);
  });

  test('a cache dir that cannot be made', async () => {
    const blocker = path.join(t.dir(), 'file');
    await writeFile(blocker, '');
    process.env.CONGRESS_CACHE_DIR = path.join(blocker, 'sub');
    expect((await cached('k', HOUR, false, async () => 'v')).body).toBe('v');
    expect(console.error).toHaveBeenCalled();
  });
});

describe('readCached', () => {
  test.each([
    ['not JSON', 'nope'],
    ['null', 'null'],
    ['no t', '{"key":"k","body":1}'],
    ['no body', '{"t":1e15,"key":"k"}'],
    ['null body', '{"t":1e15,"key":"k","body":null}'],
  ])('rejects %s', async (_, data) => {
    await writeFile(fileOf('k'), data);
    expect(await readCached('k', HOUR)).toBeNull();
  });

  test('accepts a valid entry, for contrast', async () => {
    const t0 = Date.now();
    await writeFile(fileOf('k'), JSON.stringify({ t: t0, key: 'k', body: false }));
    expect(await readCached('k', HOUR)).toEqual({ kind: 'fetched', body: false, at: t0, ttl: HOUR });
  });

  test('a missing file', async () => {
    expect(await readCached('missing', HOUR)).toBeNull();
  });
});
