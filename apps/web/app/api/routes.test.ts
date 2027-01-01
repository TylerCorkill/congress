// The route.ts files are one-line calls into lib/server/routes.ts (tested there): check each
// passes its params on.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { jsonResponse, req, serverTest, stubFetch } from '@/lib/server/testkit';

// The routes are imported after next/server is mocked (SWC doesn't hoist jest.mock over imports here).
const mockAfter = jest.fn();
jest.mock('next/server', () => ({ after: (p: unknown) => mockAfter(p) }));

let aasa: typeof import('../.well-known/apple-app-site-association/route');
let assetlinks: typeof import('../.well-known/assetlinks.json/route');
let cg: typeof import('./cg/[...path]/route');
let config: typeof import('./config/route');
let fingerprint: typeof import('./fingerprint/[congress]/route');
let titles: typeof import('./search/bills/[congress]/route');
let vote: typeof import('./vote/senate/[congress]/[session]/[roll]/route');
let votes: typeof import('./votes/senate/[congress]/[session]/route');
beforeAll(async () => {
  aasa = await import('../.well-known/apple-app-site-association/route');
  assetlinks = await import('../.well-known/assetlinks.json/route');
  cg = await import('./cg/[...path]/route');
  config = await import('./config/route');
  fingerprint = await import('./fingerprint/[congress]/route');
  titles = await import('./search/bills/[congress]/route');
  vote = await import('./vote/senate/[congress]/[session]/[roll]/route');
  votes = await import('./votes/senate/[congress]/[session]/route');
});

serverTest();

const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

describe('route handlers', () => {
  test('cg', async () => {
    const calls = stubFetch(() => jsonResponse({ ok: 1 }));
    const res = await cg.GET(req('/api/cg/bill/119'), params({ path: ['bill', '119'] }));
    expect(await res.json()).toEqual({ ok: 1 });
    expect(calls[0].url).toContain('/v3/bill/119?');
  });

  test('config', async () => {
    expect(config.dynamic).toBe('force-dynamic');
    expect(await (await config.GET(req('/api/config'))).json()).toEqual({ demoKey: false });
  });

  test('fingerprint hands its build to after()', async () => {
    stubFetch(() => jsonResponse({ members: [] }));
    expect(fingerprint.maxDuration).toBe(300);
    const res = await fingerprint.GET(req('/api/fingerprint/119'), params({ congress: '119' }));
    expect(res.status).toBe(202);
    expect(mockAfter).toHaveBeenCalledWith(expect.any(Promise));
    await mockAfter.mock.calls[0][0];
  });

  test('title search hands its build to after()', async () => {
    mockAfter.mockClear();
    stubFetch(() => jsonResponse({ bills: [] }));
    expect(titles.maxDuration).toBe(300);
    const res = await titles.GET(req('/api/search/bills/119?q=farm'), params({ congress: '119' }));
    expect(res.status).toBe(202);
    expect(mockAfter).toHaveBeenCalledWith(expect.any(Promise));
    await mockAfter.mock.calls[0][0];
  });

  test('Senate vote and list', async () => {
    const calls = stubFetch(() => new Response('<roll_call_vote/>'));
    expect((await vote.GET(req('/'), params({ congress: '119', session: '1', roll: '5' }))).status).toBe(200);
    expect((await votes.GET(req('/'), params({ congress: '119', session: '2' }))).status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([
      'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00005.xml',
      'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_2.xml',
    ]);
  });

  test('.well-known', async () => {
    expect([aasa.dynamic, assetlinks.dynamic]).toEqual(['force-dynamic', 'force-dynamic']);
    expect(aasa.GET().status).toBe(404);
    expect(assetlinks.GET().status).toBe(404);
  });
});
