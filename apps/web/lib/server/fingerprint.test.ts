import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { cached, DAY } from './cache';
import { HttpError } from './errors';
import { buildFingerprint, fingerprintFor, fingerprintKey, hasFingerprint, memberBills, PACE_MS, throttled, timing } from './fingerprint';
import { jsonResponse, serverTest, stubFetch } from './testkit';
import { holdDate } from '@congress/test-utils/clock';

serverTest();

let slept: number[];
beforeEach(() => {
  slept = [];
  jest.spyOn(timing, 'sleep').mockImplementation(async (ms) => {
    slept.push(ms);
  });
});

const pathOf = (url: string) => new URL(url).pathname.replace('/v3/', '');
const offsetOf = (url: string) => Number(new URL(url).searchParams.get('offset'));

type Item = { congress?: number; type?: string | null; number?: string | null; title?: string; introducedDate?: string; policyArea?: { name?: string } | null; latestAction?: { text?: string } | null };
const bill = (congress: number, type: string, number: string, area?: string, action?: string): Item => ({
  congress, type, number, title: `${type} ${number}`, introducedDate: '2025-01-03', policyArea: area ? { name: area } : null, latestAction: action ? { text: action } : null,
});

/** congress.gov for a Congress: member pages, and each member's sponsored list (one page each unless pages say otherwise). */
function upstream(members: object[][], sponsored: Record<string, Item[][]>) {
  return stubFetch((url) => {
    const p = pathOf(url);
    const o = offsetOf(url) / 250;
    if (p.startsWith('member/congress/')) return jsonResponse({ members: members[o] ?? [], pagination: o + 1 < members.length ? { next: 'x' } : {} });
    const id = p.split('/')[1];
    const pages = sponsored[id];
    if (!pages) return jsonResponse({ error: 'Unknown member' }, 404);
    return jsonResponse({ sponsoredLegislation: pages[o] ?? [], pagination: o + 1 < pages.length ? { next: 'x' } : {} });
  });
}

const term = (chamber: string, startYear: number, endYear?: number | null) => ({ chamber, startYear, endYear });

describe('buildFingerprint', () => {
  test('members, areas in name order, bills in member order', async () => {
    const calls = upstream(
      [
        [
          { bioguideId: 'A1', name: 'Able, Ann', partyName: 'Democratic', state: 'Ohio', district: 3, terms: { item: [term('House of Representatives', 2023, 2025), term('Senate', 2025, null)] } },
          { bioguideId: 'B2', name: 'Baker, Bob', partyName: 'Republican', state: 'Virgin Islands', terms: { item: [term('House of Representatives', 2015, 2017)] } },
        ],
        [{ bioguideId: 'A1' }, { name: 'no id' }, { bioguideId: 'C3', partyName: 'Independent', state: 'Atlantis' }],
      ],
      {
        A1: [[bill(119, 'S', '5', 'Taxation', 'Became Public Law No: 119-1.'), bill(118, 'S', '9', 'Taxation'), { congress: 119, title: 'An amendment' }], [bill(119, 'S', '5'), bill(119, 'SRES', '2', 'Health', 'Referred to the Committee')]],
        B2: [[bill(119, 'HR', '7', 'Agriculture', 'Passed House')]],
        C3: [[]],
      },
    );
    const b = { running: true, done: 0, total: 0 };
    const fp = await buildFingerprint(119, false, b);
    expect(fp).toEqual({
      congress: 119,
      members: [
        { bioguideId: 'A1', name: 'Able, Ann', party: 'D', state: 'OH', chamber: 'Senate', district: 3 },
        { bioguideId: 'B2', name: 'Baker, Bob', party: 'R', state: 'VI', chamber: 'House', district: null },
        { bioguideId: 'C3', name: '', party: 'I', state: '', chamber: 'House', district: null },
      ],
      areas: ['Agriculture', 'Health', 'Taxation'],
      bills: [
        { member: 0, type: 's', number: '5', title: 'S 5', area: 2, stage: 'Law', introduced: '2025-01-03' },
        { member: 0, type: 'sres', number: '2', title: 'SRES 2', area: 1, stage: 'Committee', introduced: '2025-01-03' },
        { member: 1, type: 'hr', number: '7', title: 'HR 7', area: 0, stage: 'Passed House', introduced: '2025-01-03' },
      ],
    });
    expect([b.done, b.total]).toEqual([3, 3]);
    expect(calls[0].url).toBe('https://api.congress.gov/v3/member/congress/119?format=json&limit=250&offset=0&api_key=test-key');
    expect(calls.filter((c) => c.url.includes('/A1/'))).toHaveLength(2);
  });

  test('a bill with no policy area, and odd member records', async () => {
    upstream([[{ bioguideId: 'A1', terms: { item: [{ startYear: 2030 }] } }, { bioguideId: 'B2', terms: { item: [{}] } }]], {
      A1: [[{ ...bill(119, 'hr', '1'), title: undefined, introducedDate: undefined, latestAction: {} }]],
      B2: [[]],
    });
    const fp = await buildFingerprint(119, false, { running: true, done: 0, total: 0 });
    expect(fp.members[0]).toMatchObject({ chamber: 'House', name: '' });
    expect(fp.members[1]).toMatchObject({ chamber: 'House' });
    expect(fp.bills).toEqual([{ member: 0, type: 'hr', number: '1', title: '', area: -1, stage: 'Introduced', introduced: '' }]);
  });

  test('stops after 8 member pages', async () => {
    const calls = upstream(Array.from({ length: 10 }, () => []), {});
    stubFetch((url) => {
      calls.push({ url });
      return jsonResponse({ members: [{ bioguideId: `M${offsetOf(url)}` }], pagination: { next: 'x' } });
    });
    const fp = await buildFingerprint(119, false, { running: true, done: 0, total: 0 });
    expect(fp.members).toHaveLength(8);
    expect(calls.filter((c) => c.url.includes('member/congress'))).toHaveLength(8);
  });

  test('a member whose list fails: the others finish, then the first error, with its status', async () => {
    upstream([[{ bioguideId: 'A1' }, { bioguideId: 'Z9' }, { bioguideId: 'B2' }]], { A1: [[]], B2: [[]] });
    const b = { running: true, done: 0, total: 0 };
    const err = (await buildFingerprint(119, false, b).catch((e) => e)) as HttpError;
    expect(err).toEqual(new HttpError(404, 'sponsored legislation of Z9: Unknown member'));
    expect(err.status).toBe(404);
    expect(b.done).toBe(3);
  });

  test('a non-HTTP failure', async () => {
    upstream([[{ bioguideId: 'A1' }]], {});
    stubFetch((url) => (url.includes('member/congress') ? jsonResponse({ members: [{ bioguideId: 'A1' }] }) : new Response('not json')));
    const err = (await buildFingerprint(119, false, { running: true, done: 0, total: 0 }).catch((e) => e)) as Error;
    expect(err).not.toBeInstanceOf(HttpError);
    expect(err.message).toBe('sponsored legislation of A1: api.congress.gov returned invalid JSON for member/A1/sponsored-legislation');
  });

  test('a member page without members', async () => {
    stubFetch(() => jsonResponse({ pagination: { next: 'x' } }));
    expect((await buildFingerprint(119, false, { running: true, done: 0, total: 0 })).members).toEqual([]);
  });

  test('a member list failure', async () => {
    stubFetch(() => jsonResponse({ error: 'nope' }, 400));
    await expect(buildFingerprint(119, false, { running: true, done: 0, total: 0 })).rejects.toEqual(new HttpError(400, 'nope'));
  });

  test('a non-Error failure', async () => {
    upstream([[{ bioguideId: 'A1' }]], {});
    const spy = jest.spyOn(globalThis, 'fetch');
    spy.mockImplementation(async (u) => (String(u).includes('member/congress') ? jsonResponse({ members: [{ bioguideId: 'A1' }] }) : Promise.reject('down')));
    await expect(buildFingerprint(119, false, { running: true, done: 0, total: 0 })).rejects.toThrow('sponsored legislation of A1: fetch failed: down');
  });
});

describe('memberBills', () => {
  test('pages the whole list, skipping repeats, other Congresses and amendments', async () => {
    const calls = upstream([], { A1: [[bill(119, 'HR', '1'), bill(117, 'HR', '9')], [bill(119, 'HR', '1'), { congress: 119, type: null, number: '3' }, { congress: 119, type: 'HR', number: null }], [bill(119, 'HJRES', '4')]] });
    const bills = await memberBills('A1', 119, false);
    expect(bills.map((b) => b.bill.type + b.bill.number)).toEqual(['hr1', 'hjres4']);
    expect(calls.map((c) => offsetOf(c.url))).toEqual([0, 250, 500]);
  });

  test('an empty page ends it, whatever pagination says', async () => {
    const calls = stubFetch(() => jsonResponse({ pagination: { next: 'x' } }));
    expect(await memberBills('A1', 119, false)).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  test('at most 100 pages', async () => {
    const calls = stubFetch(() => jsonResponse({ sponsoredLegislation: [bill(1, 'HR', '1')], pagination: { next: 'x' } }));
    await memberBills('A1', 119, false);
    expect(calls).toHaveLength(100);
  });
});

describe('throttled', () => {
  test('paces upstream requests, not cache hits', async () => {
    const pace = jest.spyOn(timing, 'pace');
    stubFetch(() => jsonResponse({}));
    await throttled('bill', {}, false);
    await throttled('bill', {}, false);
    expect(pace).toHaveBeenCalledTimes(1);
  });

  test('retries a 429 or 5xx twice, waiting Retry-After (else 30 s)', async () => {
    jest.spyOn(timing, 'pace').mockResolvedValue();
    const statuses = [429, 503];
    const calls = stubFetch(() => {
      const s = statuses.shift();
      return s ? new Response('busy', { status: s, headers: s === 429 ? { 'Retry-After': '5' } : {} }) : jsonResponse({ ok: 1 });
    });
    expect((await throttled('bill', {}, false)).body).toEqual({ ok: 1 });
    expect(calls).toHaveLength(3);
    expect(slept).toEqual([5000, 30e3]);
  });

  test.each([['0'], ['601'], ['x'], ['1.5']])('an unusable Retry-After %j waits 30 s', async (ra) => {
    let n = 0;
    stubFetch(() => (n++ ? jsonResponse({}) : new Response('', { status: 429, headers: { 'Retry-After': ra } })));
    await throttled('bill', {}, false);
    expect(slept).toContain(30e3);
  });

  test('gives up after the third try, and never retries a 4xx', async () => {
    let calls = stubFetch(() => new Response('', { status: 500 }));
    await expect(throttled('bill', {}, false)).rejects.toMatchObject({ status: 500 });
    expect(calls).toHaveLength(3);
    calls = stubFetch(() => new Response('', { status: 404 }));
    await expect(throttled('bill', {}, false)).rejects.toMatchObject({ status: 404 });
    expect(calls).toHaveLength(1);
    calls = stubFetch(() => new Response('bad'));
    await expect(throttled('bill', {}, false)).rejects.toThrow('invalid JSON');
    expect(calls).toHaveLength(1);
  });
});

describe('timing', () => {
  test('pace spaces slots PACE_MS apart', async () => {
    jest.useFakeTimers({ now: 1e9 });
    await timing.pace();
    await timing.pace();
    await timing.pace();
    expect(slept).toEqual([0, PACE_MS, 2 * PACE_MS]);
  });

  test('sleep waits', async () => {
    jest.mocked(timing.sleep).mockRestore();
    jest.useFakeTimers();
    let done = false;
    const p = timing.sleep(1000).then(() => (done = true));
    await jest.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await p;
    expect(done).toBe(true);
  });
});

describe('fingerprintFor', () => {
  const kept: Promise<unknown>[] = [];
  const keepAlive = (p: Promise<unknown>) => void kept.push(p);
  beforeEach(() => void kept.splice(0));

  test('refused with DEMO_KEY', async () => {
    delete process.env.CONGRESS_API_KEY;
    await expect(fingerprintFor(119, false, keepAlive)).rejects.toMatchObject({ status: 403 });
  });

  test('builds in the background, reports progress, then serves the cache', async () => {
    holdDate(); // while the 119th is the current Congress
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let counted!: () => void;
    const membersCounted = new Promise<void>((r) => (counted = r)); // the build asks for bills once it has every member
    upstream([[{ bioguideId: 'A1' }]], { A1: [[bill(119, 'HR', '1', 'Health')]] });
    const fetch = jest.mocked(globalThis.fetch);
    const real = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (u, i) => {
      if (String(u).includes('sponsored')) {
        counted();
        await gate;
      }
      return real(u, i);
    });

    expect(await fingerprintFor(119, false, keepAlive)).toEqual({ building: true, done: 0, total: 0 });
    expect(kept).toHaveLength(1);
    await membersCounted;
    expect(await fingerprintFor(119, false, keepAlive)).toEqual({ building: true, done: 0, total: 1 });
    expect(kept).toHaveLength(1);
    release();
    await kept[0];
    const f = await fingerprintFor(119, false, keepAlive);
    expect(f).toMatchObject({ kind: 'fetched', ttl: DAY, body: { congress: 119, areas: ['Health'] } });
    // fresh rebuilds.
    expect(await fingerprintFor(119, true, keepAlive)).toEqual({ building: true, done: 0, total: 0 });
    await kept[1];
  });

  test('a failed build reports its error once, then starts over', async () => {
    stubFetch(() => jsonResponse({ error: 'down' }, 400));
    await fingerprintFor(119, false, keepAlive);
    await kept[0];
    await expect(fingerprintFor(119, false, keepAlive)).rejects.toEqual(new HttpError(400, 'down'));
    expect(await fingerprintFor(119, false, keepAlive)).toEqual({ building: true, done: 0, total: 0 });
    await kept[1];
  });

  test('a build started while the cache was read', async () => {
    upstream([[]], {});
    const a = fingerprintFor(119, false, keepAlive);
    const b = fingerprintFor(119, false, keepAlive);
    expect(await a).toEqual({ building: true, done: 0, total: 0 });
    expect(await b).toEqual({ building: true, done: 0, total: 0 });
    expect(kept).toHaveLength(1);
    await kept[0];
  });

  test('a cached aggregate is served without a build', async () => {
    await cached(fingerprintKey(100), DAY, false, async () => ({ congress: 100 }));
    expect(await fingerprintFor(100, false, keepAlive)).toMatchObject({ body: { congress: 100 }, ttl: 30 * DAY });
    expect(kept).toHaveLength(0);
  });
});

test('hasFingerprint', () => {
  jest.useFakeTimers({ now: new Date('2026-06-01T00:00:00Z') });
  expect([92, 93, 119, 120].map(hasFingerprint)).toEqual([false, true, true, false]);
});
