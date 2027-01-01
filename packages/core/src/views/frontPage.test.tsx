import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { congressApi } from '@congress/api/generated';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { billsEnvelope, decemberWeekLaws } from '@congress/test-utils/fixtures/bills';
import { decemberWeekRoutes } from '@congress/test-utils/fixtures/frontPage';
import { houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { decemberWeekSenateVotes, rollCall, senateVoteList, voteMember } from '@congress/test-utils/fixtures/senate';
import { renderHookWithStore } from '@congress/test-utils/render';
import { parseBillsParams } from '../routeParams';
import { senateApi } from '../store/senateApi';
import { useBillsView } from './bills';
import { useFrontPage, type FrontPage } from './frontPage';

const DEC_12 = Date.parse('2026-12-12T12:00:00-05:00');
let stub: FetchStub;
beforeEach(() => holdDate(DEC_12));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const params = (sp: Record<string, string> = {}) => parseBillsParams(sp);
const plain = (s?: string) => s?.replace(/\u00a0/g, ' ');
const heads = (f: FrontPage) => [f.lead, ...f.more].map((s) => plain(s?.headline));

const HOUSE_LIST = '/api/cg/house-vote/119/2';
const SENATE_LIST = '/api/votes/senate/119/2';
const LAWS = '/api/cg/law/119';
const ROLL = '/api/vote/senate/119/2/305';
const FARM = '/api/cg/bill/119/hr/11270';
/** Every request the front page makes in the week, sorted. */
const WEEK = [
  '/api/cg/bill/119/hconres/126',
  '/api/cg/bill/119/hr/11270',
  '/api/cg/bill/119/hr/1520',
  '/api/cg/bill/119/hr/4624',
  HOUSE_LIST,
  ...[340, 341, 342, 346, 354, 355].map((n) => `${HOUSE_LIST}/${n}`),
  LAWS,
  SENATE_LIST,
].sort();
const asked = () => stub.calls.map((c) => c.path).sort();

const start = (routes: StubRoutes = decemberWeekRoutes(), sp: Record<string, string> = {}, config?: { demoKey: boolean }) => {
  stub = stubFetch(routes);
  return renderHookWithStore((p: Record<string, string>) => useFrontPage(params(p)), { initialProps: sp, config });
};
const loaded = async (r: ReturnType<typeof start>) => {
  await waitFor(() => expect(r.result.current.loading).toBe(false));
  return r.result.current;
};
/** The Senate's agreement to H.R. 1520 as the only moment. */
const senateOnly = (over: StubRoutes = {}): StubRoutes => ({
  ...decemberWeekRoutes(),
  [LAWS]: { body: {} },
  [HOUSE_LIST]: { body: houseVotesEnvelope([]) },
  ...over,
});
const members = [voteMember({ party: 'R', vote: 'Yes' }), voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'D', vote: 'No' })];

describe('useFrontPage', () => {
  test('the farm bill week: four stories at once, the lead with its parties, in 13 requests', async () => {
    const r = start();
    expect(r.result.current).toMatchObject({ loading: true, more: [] });
    const f = await loaded(r);
    expect(heads(f)).toEqual([
      'House passes the Farm, Food, and National Security Act of 2026, 376 to 43',
      'Senate agrees to House changes to H.R. 1520, 82 to 14',
      'Muhammad Ali American Boxing Revival Act of 2026 becomes law',
      'House agrees to H.Con.Res. 126, 213 to 208',
    ]);
    expect(f.lead).toMatchObject({ href: '/bill/119/hr/11270', meta: 'H.R.\u00a011270, December\u00a011' });
    expect(f.lead?.totals?.map((t) => [t.party, t.yes, t.no])).toEqual([
      ['D', 207, 0],
      ['I', 1, 0],
      ['R', 168, 43],
    ].sort((a, b) => 'DIR'.indexOf(a[0] as string) - 'DIR'.indexOf(b[0] as string)));
    expect(plain(f.lead?.split)).toBe('Every Democrat who voted said yes. One in five Republicans who voted said no.');
    expect(f.more[0]).toMatchObject({ detail: expect.stringContaining('Further Continuing Appropriations'), href: '/bill/119/hr/1520' });
    expect(f.more[0]).not.toHaveProperty('totals');
    expect(asked()).toEqual(WEEK);
  });

  test('a quiet week: the three lists and nothing else', async () => {
    jest.setSystemTime(Date.parse('2026-12-30T12:00:00-05:00'));
    const f = await loaded(start());
    expect(f.lead).toBeUndefined();
    expect(f.more).toEqual([]);
    expect(asked()).toEqual([HOUSE_LIST, LAWS, SENATE_LIST]);
  });

  test.each([LAWS, HOUSE_LIST, SENATE_LIST, `${HOUSE_LIST}/354`])('a failed %s gives no front page', async (path) => {
    const f = await loaded(start({ ...decemberWeekRoutes(), [path]: { status: 500, body: { error: 'x' } } }));
    expect(f).toMatchObject({ loading: false, more: [] });
    expect(f.lead).toBeUndefined();
  });

  test('a failed title uses the bill number', async () => {
    const f = await loaded(start({ ...decemberWeekRoutes(), [FARM]: { status: 500, body: { error: 'x' } } }));
    expect(plain(f.lead?.headline)).toBe('House passes H.R. 11270, 376 to 43');
    expect(f.lead?.detail).toBeUndefined();
  });

  test('a Senate lead reads its members for the counts by party', async () => {
    const f = await loaded(start(senateOnly({ [ROLL]: { body: rollCall({ members }) } })));
    expect(f.lead?.totals).toHaveLength(2);
    expect(plain(f.lead?.split)).toContain('Republican');
    expect(stub.callsTo(ROLL)).toHaveLength(1);
  });

  test.each([
    ['cannot be read', { status: 500, body: { error: 'x' } }],
    ['are empty', { body: rollCall({ members: [] }) }],
  ])('a Senate lead whose members %s has no table or sentence', async (_, reply) => {
    const f = await loaded(start(senateOnly({ [ROLL]: reply })));
    expect(plain(f.lead?.headline)).toContain('Senate agrees to House changes');
    expect(f.lead).not.toHaveProperty('totals');
    expect(f.lead).not.toHaveProperty('split');
  });

  test('a new law as the lead has neither', async () => {
    const f = await loaded(start({ ...decemberWeekRoutes(), [HOUSE_LIST]: { body: houseVotesEnvelope([]) }, [SENATE_LIST]: { body: { votes: [] } } }));
    expect(plain(f.lead?.headline)).toContain('becomes law');
    expect(f.lead).not.toHaveProperty('totals');
    expect(f.more.length).toBe(3);
    expect(decemberWeekLaws.length).toBe(7);
  });

  test('coming back to the page with the store warm asks for nothing', async () => {
    const r = start();
    await loaded(r);
    r.unmount();
    stub.calls.length = 0;
    const wrapper = ({ children }: { children: ReactNode }) => <Provider store={r.store}>{children}</Provider>;
    const again = renderHook(() => useFrontPage(params()), { wrapper });
    await waitFor(() => expect(again.result.current.lead).toBeDefined());
    expect(stub.calls).toEqual([]);
  });

  test('the demo key asks for nothing', async () => {
    const f = await loaded(start(decemberWeekRoutes(), {}, { demoKey: true }));
    expect(f.lead).toBeUndefined();
    expect(stub.calls).toEqual([]);
  });

  test.each<Record<string, string>>([
    { chamber: 'house' },
    { type: 'hr' },
    { type: 'law' },
    { from: '2026-01-01' },
    { to: '2026-01-01' },
    { offset: '50' },
    { sort: 'action' },
    { congress: '118' },
  ])('%j asks for nothing, and clearing it loads the front page once', async (sp) => {
    const r = start(decemberWeekRoutes(), sp);
    expect(await loaded(r)).toMatchObject({ loading: false, more: [] });
    expect(stub.calls).toEqual([]);
    r.rerender({});
    await waitFor(() => expect(r.result.current.lead).toBeDefined());
    r.rerender(sp);
    expect(r.result.current.lead).toBeUndefined();
    // The store has since let its answers go (they are kept five minutes).
    act(() => {
      r.store.dispatch(congressApi.util.resetApiState());
      r.store.dispatch(senateApi.util.resetApiState());
    });
    r.rerender({});
    // At once, from what was loaded.
    expect(r.result.current.lead).toBeDefined();
    await act(async () => {});
    expect(asked()).toEqual(WEEK);
  });

  test('another page size still has it, and an unknown sort reads as the default', async () => {
    expect((await loaded(start(decemberWeekRoutes(), { limit: '100' }))).lead).toBeDefined();
    stub.restore();
    stub = stubFetch(decemberWeekRoutes());
    const r = renderHookWithStore(() => useBillsView(params({ sort: 'nonsense' })));
    await waitFor(() => expect(r.result.current.frontPage.lead).toBeDefined());
  });

  test('the bill list does not wait for it', async () => {
    stub = stubFetch({ ...decemberWeekRoutes(), '/api/cg/bill/119': { body: billsEnvelope([]) } });
    const release = stub.hold(/house-vote|law|votes\/senate/);
    const r = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(r.result.current.body).toBe('empty'));
    expect(r.result.current.frontPage.loading).toBe(true);
    release();
    await waitFor(() => expect(r.result.current.frontPage.lead).toBeDefined());
  });

  test('the second session starts once its year has, and the 120th Congress has no front page and no error', async () => {
    jest.setSystemTime(Date.parse('2027-01-04T12:00:00-05:00'));
    const none = { body: billsEnvelope([]) };
    const f = await loaded(
      start({
        '/api/cg/law/120': none,
        '/api/cg/house-vote/120/1': { body: houseVotesEnvelope([]) },
        '/api/votes/senate/120/1': { body: { votes: [] } },
      }),
    );
    expect(f).toMatchObject({ loading: false, more: [] });
    expect(f.lead).toBeUndefined();
    expect(stub.unmatched).toEqual([]);
  });

  test('refetch skips the caches and takes the new time', async () => {
    const r = start();
    await loaded(r);
    jest.setSystemTime(Date.parse('2026-12-30T12:00:00-05:00'));
    stub.calls.length = 0;
    act(() => r.result.current.refetch());
    await waitFor(() => expect(r.result.current.lead).toBeUndefined());
    expect(asked()).toEqual([HOUSE_LIST, LAWS, SENATE_LIST]);
    expect(stub.calls.every((c) => c.headers['cache-control'] === 'no-cache')).toBe(true);
  });

  test('a failed refetch keeps the front page on screen', async () => {
    const r = start();
    const first = await loaded(r);
    stub.set({ [LAWS]: { status: 500, body: { error: 'x' } } });
    stub.calls.length = 0;
    await act(async () => r.result.current.refetch());
    await waitFor(() => expect(stub.callsTo(LAWS)).toHaveLength(1));
    await act(async () => {});
    expect(r.result.current.lead).toEqual(first.lead);
    expect(r.result.current.more).toEqual(first.more);
  });

  test('a refetch keeps a title and the counts it cannot read again', async () => {
    const r = start(senateOnly({ [ROLL]: { body: rollCall({ members }) } }));
    const first = await loaded(r);
    const gone = { status: 500, body: { error: 'x' } };
    stub.set({ [ROLL]: gone, '/api/cg/bill/119/hr/1520': gone });
    stub.calls.length = 0;
    act(() => r.result.current.refetch());
    await waitFor(() => expect(stub.callsTo(ROLL)).toHaveLength(1));
    await act(async () => {});
    expect(r.result.current.lead).toEqual(first.lead);
  });
  test('a refetch never gives a newer vote the older vote’s counts', async () => {
    const r = start(senateOnly({ [ROLL]: { body: rollCall({ members }) } }));
    await loaded(r);
    // The Senate votes on the same bill again, and that vote's members can't be read.
    const old = decemberWeekSenateVotes.find((v) => v.roll === 305)!;
    stub.set({
      [SENATE_LIST]: { body: senateVoteList({ votes: [{ ...old, roll: 330, yeas: 70, nays: 30 }, ...decemberWeekSenateVotes] }) },
      '/api/vote/senate/119/2/330': { status: 500, body: { error: 'x' } },
    });
    act(() => r.result.current.refetch());
    await waitFor(() => expect(plain(r.result.current.lead?.headline)).toContain('70 to 30'));
    expect(r.result.current.lead).not.toHaveProperty('totals');
    expect(r.result.current.lead).not.toHaveProperty('split');
  });
});

test('the fixtures have the week’s Senate votes', () => expect(decemberWeekSenateVotes).toHaveLength(13));
