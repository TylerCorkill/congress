import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { cached, DAY } from './cache';
import { titleSearchGET } from './routes';
import { timing } from './fingerprint';
import { jsonResponse, read, req, serverTest, stubFetch } from './testkit';
import { SHORT_TTL, titlesKey } from './titles';
import { holdDate } from '@congress/test-utils/clock';

serverTest();

const later = (ms: number) => jest.setSystemTime(Date.now() + ms);
beforeEach(() => {
  holdDate(Date.UTC(2026, 11, 31, 12)); // while the 119th is the current Congress
  jest.spyOn(timing, 'sleep').mockImplementation(async () => {});
});

type Item = { type?: string; number?: string; title?: string; introducedDate?: string; latestAction?: { text?: string; actionDate?: string } | null };
const bill = (n: number, title = `An Act ${n}`): Item => ({
  type: 'HR',
  number: String(n),
  title,
  introducedDate: '2025-01-03',
  latestAction: { text: 'Referred', actionDate: '2025-01-04' },
});
const offsetOf = (url: string) => Number(new URL(url).searchParams.get('offset'));

/** congress.gov's bill list as it stands when each page is asked for. */
const upstream = (list: () => Item[], count = () => list().length) =>
  stubFetch((url) => jsonResponse({ bills: list().slice(offsetOf(url), offsetOf(url) + 250), pagination: { count: count() } }));

let building: Promise<unknown>[] = [];
const keepAlive = (p: Promise<unknown>) => void building.push(p);
const built = async () => {
  await Promise.all(building);
  building = [];
};
const search = async (query: string, congress = '119') => read(await titleSearchGET(req(`/api/search/bills/${congress}?${query}`), congress, keepAlive));
/** Searches, waiting out the build. */
const ready = async (query: string, congress = '119') => {
  const res = await search(query, congress);
  if (res.status !== 202) return res;
  await built();
  return search(query, congress);
};

describe('title search', () => {
  test('answers 202 while the list is read, then the matches, then from the cache', async () => {
    const all = Array.from({ length: 600 }, (_, i) => bill(i + 1, (i + 1) % 100 ? `An Act ${i + 1}` : `Farm Act ${i + 1}`));
    const calls = upstream(() => all);
    const first = await search('q=farm');
    expect([first.status, first.body]).toEqual([202, { building: true, done: 0, total: 0 }]);
    await built();
    const res = await search('q=farm');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ congress: 119, total: 6, listed: 600, closest: true });
    expect(res.body.bills).toHaveLength(6);
    expect(res.body.bills[0]).toEqual({ type: 'hr', number: '600', title: 'Farm Act 600', introducedDate: '2025-01-03', latestAction: { text: 'Referred', actionDate: '2025-01-04' } });
    expect([res.header('X-Fetched-At'), res.header('X-Cache-TTL')]).toEqual([String(Date.now()), String(DAY / 1000)]);
    // Three pages and page 1 again, each fetched fresh, newest-updated first.
    expect(calls.map((c) => offsetOf(c.url))).toEqual([0, 250, 500, 0]);
    expect(calls[0].url).toBe('https://api.congress.gov/v3/bill/119?format=json&limit=250&offset=0&sort=updateDate+desc&api_key=test-key');
    await search('q=act');
    expect(calls).toHaveLength(4);
  });

  test('progress, and one build for two searches at once', async () => {
    const all = Array.from({ length: 300 }, (_, i) => bill(i + 1));
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    const calls = stubFetch(async (url) => {
      if (offsetOf(url)) await held;
      return jsonResponse({ bills: all.slice(offsetOf(url), offsetOf(url) + 250), pagination: { count: 300 } });
    });
    const both = await Promise.all([search('q=act'), search('q=act')]);
    expect(both.map((r) => r.status)).toEqual([202, 202]);
    while (calls.length < 2) await new Promise((r) => setImmediate(r));
    expect((await search('q=act')).body).toEqual({ building: true, done: 250, total: 300 });
    release();
    await built();
    expect((await search('q=act')).body.total).toBe(300);
    expect(calls).toHaveLength(3);
  });

  test('pages of matches: 50 at most, from offset', async () => {
    upstream(() => Array.from({ length: 120 }, (_, i) => bill(i + 1)));
    const numbers = async (query: string) => (await ready(`q=act&${query}`)).body.bills.map((b: { number: string }) => Number(b.number));
    expect(await numbers('')).toHaveLength(50);
    expect(await numbers('limit=500')).toHaveLength(50);
    expect(await numbers('limit=2&offset=1')).toEqual([119, 118]);
    expect(await numbers('limit=2&offset=-5')).toEqual([120, 119]);
    expect(await numbers('limit=nonsense&offset=nonsense')).toHaveLength(50);
    expect((await ready('q=act&offset=999')).body).toMatchObject({ total: 120, bills: [] });
  });

  test('expired, and ?fresh=1, read the list again; a past Congress is kept 30 days', async () => {
    const calls = upstream(() => [bill(1)]);
    await ready('q=act');
    later(DAY - 1);
    expect((await search('q=act')).status).toBe(200);
    later(1);
    expect((await search('q=act')).status).toBe(202);
    await built();
    later(SHORT_TTL);
    expect((await search('q=act&fresh=1')).status).toBe(202);
    await built();
    expect(calls).toHaveLength(6);
    expect((await ready('q=act', '118')).header('X-Cache-TTL')).toBe(String((30 * DAY) / 1000));
  });

  test('?fresh=1 is ignored while the list is under half an hour old', async () => {
    const calls = upstream(() => [bill(1)]);
    await ready('q=act');
    later(SHORT_TTL - 1);
    expect((await search('q=act&fresh=1')).status).toBe(200);
    expect(building).toHaveLength(0);
    expect(calls).toHaveLength(2);
    later(1);
    expect((await search('q=act&fresh=1')).status).toBe(202);
    await built();
    expect(calls).toHaveLength(4);
  });

  test('a past Congress’s list from before it ended is read once more', async () => {
    const calls = upstream(() => [bill(1)]);
    await ready('q=act');
    jest.setSystemTime(Date.UTC(2027, 0, 5));
    expect((await search('q=act')).status).toBe(202);
    await built();
    later(29 * DAY);
    expect((await search('q=act')).status).toBe(200);
    expect(calls).toHaveLength(4);
  });

  test('an empty Congress, kept only half an hour', async () => {
    let list: Item[] = [];
    const calls = upstream(() => list);
    const res = await ready('q=act');
    expect(res.body).toEqual({ congress: 119, total: 0, listed: 0, closest: false, bills: [] });
    expect(res.header('X-Cache-TTL')).toBe(String(SHORT_TTL / 1000));
    expect(calls).toHaveLength(1);
    list = [bill(1)];
    later(SHORT_TTL);
    expect((await ready('q=act')).body.total).toBe(1);
  });

  test('repeats are dropped, and page 1 again adds a bill that moved to the top', async () => {
    const all = Array.from({ length: 300 }, (_, i) => bill(i + 1));
    stubFetch((url) => {
      const o = offsetOf(url);
      // The last bill is updated after page 1 was read: page 2 repeats one and lacks it.
      if (o === 250) all.unshift(all.pop()!);
      return jsonResponse({ bills: all.slice(o, o + 250), pagination: { count: 300 } });
    });
    const res = await ready('q=act');
    expect(res.body.total).toBe(300);
    expect(res.header('X-Cache-TTL')).toBe(String(DAY / 1000));
    expect(console.warn).not.toHaveBeenCalled();
  });

  test('a list short of its count is logged, served, and read again in half an hour', async () => {
    upstream(() => [bill(1)], () => 2);
    const res = await ready('q=act');
    expect(res.body.total).toBe(1);
    expect(res.header('X-Cache-TTL')).toBe(String(SHORT_TTL / 1000));
    expect(console.warn).toHaveBeenCalledWith('bill titles of the 119th Congress: 1 bills read, congress.gov counts 2');
    later(SHORT_TTL);
    expect((await search('q=act')).status).toBe(202);
    await built();
  });

  test('bills with no latest action, no title or no date, and rows that are no bill', async () => {
    upstream(
      () => [{ type: 'S', number: '2', title: 'Bare Act' }, { type: 'S', number: '3', title: 'Half Act', latestAction: {} }, { title: 'No number' }, { type: 'S', number: '4' }],
      () => 3,
    );
    expect((await ready('q=act')).body.bills).toEqual([
      { type: 's', number: '3', title: 'Half Act', introducedDate: '', latestAction: { text: '', actionDate: '' } },
      { type: 's', number: '2', title: 'Bare Act', introducedDate: '', latestAction: null },
    ]);
  });

  test('page 1 again without a count keeps the first count', async () => {
    let asked = 0;
    stubFetch(() => jsonResponse({ bills: [bill(1)], pagination: asked++ ? undefined : { count: 1 } }));
    expect((await ready('q=act')).header('X-Cache-TTL')).toBe(String(DAY / 1000));
  });

  test('pages without bills or a count', async () => {
    stubFetch(() => jsonResponse({}));
    expect((await ready('q=act')).body.total).toBe(0);
  });

  test('a failed page reports once, stops the others, and the next search tries again', async () => {
    const all = Array.from({ length: 2000 }, (_, i) => bill(i + 1));
    let down = true;
    const calls = stubFetch((url) => {
      if (down && offsetOf(url) === 250) return jsonResponse({ error: 'No such list' }, 400);
      return jsonResponse({ bills: all.slice(offsetOf(url), offsetOf(url) + 250), pagination: { count: 2000 } });
    });
    const res = await ready('q=act');
    expect([res.status, res.body]).toEqual([400, { error: 'No such list' }]);
    expect(calls.length).toBeLessThanOrEqual(5);
    down = false;
    expect((await ready('q=act')).body.total).toBe(2000);
  });

  test('refusals: no key, a Congress out of range, a query too short', async () => {
    const calls = upstream(() => []);
    expect((await search('q=farm', '92')).status).toBe(404);
    expect((await search('q=farm', '120')).status).toBe(404);
    expect((await search('q=farm', 'x')).status).toBe(400);
    expect((await search('q=a+b')).status).toBe(400);
    expect((await search('')).status).toBe(400);
    delete process.env.CONGRESS_API_KEY;
    expect((await search('q=farm')).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  test('a query is cut at 300 characters', async () => {
    await cached(titlesKey(119), DAY, true, async () => ({ complete: true, bills: [{ type: 'hr', number: '1', title: 'farm', introducedDate: '', latestAction: null }] }));
    expect((await search(`q=${'farm+'.repeat(60)}zebra`)).body.total).toBe(1);
  });
});
