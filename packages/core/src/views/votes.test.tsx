import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteEnvelope, houseVoteListItem, houseVoteListItemAmendment, houseVoteListItemSparse, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember, senateVoteList, senateVoteListEmpty } from '@congress/test-utils/fixtures/senate';
import { currentCongress, congressFirstYear } from '../format';
import { parseVotesParams } from '../routeParams';
import { useVotesView, VOTES_PAGE } from './votes';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const C = currentCongress();
const params = (sp: Record<string, string> = {}) => parseVotesParams({ congress: String(C), ...sp });
// Fake only the clock (Date), so waitFor and timers keep working.
const clock = (ms: number) =>
  jest.useFakeTimers({ now: ms, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'] });
const secondYear = Date.UTC(congressFirstYear(C) + 1, 0, 10);
const firstYear = Date.UTC(congressFirstYear(C), 5, 1);

const H = `/api/cg/house-vote/${C}`;
const list = (session: number, ...v: ReturnType<typeof houseVoteListItem>[]) => ({
  body: houseVotesEnvelope((v.length ? v : [houseVoteListItem(), houseVoteListItemAmendment(), houseVoteListItemSparse()]).map((x) => ({ ...x, congress: C, sessionNumber: session }))),
});
const detailRoutes = (session: number) => ({
  [`${H}/${session}/190`]: { body: houseVoteEnvelope() },
  [`${H}/${session}/191`]: { body: { request: {} } },
  [`${H}/${session}/1`]: { status: 500, body: { error: 'x' } },
});
const senateRoutes = (session: number) => ({
  [`/api/votes/senate/${C}/${session}`]: { body: senateVoteList() },
  [`/api/vote/senate/${C}/${session}/372`]: {
    body: rollCall({
      members: [voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'R', vote: 'No' }), voteMember({ party: 'I', vote: 'Yes' }), voteMember({ party: 'R', vote: 'Not Voting' })],
    }),
  },
  [`/api/vote/senate/${C}/${session}/371`]: { status: 500, body: { error: 'x' } },
});

describe('useVotesView', () => {
  test('default session probes the later one; both chambers merge and sort newest first', async () => {
    clock(secondYear);
    stub = stubFetch({ [`${H}/2`]: list(2), ...detailRoutes(2), ...senateRoutes(2) });
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useVotesView(params()));
    expect(result.current.loading).toBe(true);
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBe(2);
    expect(result.current.eyebrow).toContain('2nd session');
    await waitFor(() => expect(result.current.houseLoaded).toBe(3));
    expect(result.current.houseTotal).toBe(3);
    expect(result.current.rows).toHaveLength(5);
    expect(result.current.page).toHaveLength(5);
    expect(result.current.errors).toEqual([]);
    expect(result.current.chambers).toEqual(new Set(['House', 'Senate']));
    expect(result.current.result).toBe('');
    expect(result.current.sort).toBe('');
    expect(result.current.pageSize).toBe(VOTES_PAGE);
    expect(result.current.pageHref(0)).toBe('/votes');
    const house190 = result.current.rows.find((r) => r.chamber === 'House' && r.roll === 190)!;
    expect(house190.question).toBe('On Passage');
    expect(result.current.pendingHouse(house190)).toBe(false);
    expect(result.current.marginRows.length).toBeGreaterThan(0);
  });

  test('an empty later session falls back to session 1', async () => {
    clock(secondYear);
    stub = stubFetch({
      [`${H}/2`]: { body: houseVotesEnvelope([]) },
      [`/api/votes/senate/${C}/2`]: { body: senateVoteListEmpty() },
      [`${H}/1`]: list(1, houseVoteListItem()),
      [`/api/votes/senate/${C}/1`]: { body: senateVoteList() },
      ...detailRoutes(1),
    });
    const { result } = renderHookWithStore(() => useVotesView(params()));
    await waitFor(() => expect(result.current.session).toBe(1));
    await waitFor(() => expect(result.current.rows.length).toBeGreaterThan(0));
  });

  test('before the second year the default is session 1 with no probe; chamber filters skip the other chamber', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1, houseVoteListItem()), ...detailRoutes(1), ...senateRoutes(1) });
    const both = renderHookWithStore(() => useVotesView(params()));
    await waitFor(() => expect(both.result.current.loading).toBe(false));
    expect(both.result.current.session).toBe(1);
    expect(stub.callsTo(`${H}/2`)).toHaveLength(0);
    const house = renderHookWithStore(() => useVotesView(params({ chamber: 'house', session: '1' })));
    await waitFor(() => expect(house.result.current.houseLoaded).toBe(1));
    expect(house.result.current.rows.every((r) => r.chamber === 'House')).toBe(true);
    const senate = renderHookWithStore(() => useVotesView(params({ chamber: 'senate', session: '1' })));
    await waitFor(() => expect(senate.result.current.rows).toHaveLength(2));
    expect(senate.result.current.houseTotal).toBe(0);
    expect(senate.result.current.wantAll).toBe(false);
  });

  test('a probe for a single chamber (session 2 of the Senate only / House only)', async () => {
    clock(secondYear);
    stub = stubFetch({ [`${H}/2`]: list(2, houseVoteListItem()), ...detailRoutes(2), ...senateRoutes(2) });
    const s = renderHookWithStore(() => useVotesView(params({ chamber: 'senate' })));
    await waitFor(() => expect(s.result.current.rows).toHaveLength(2));
    const h = renderHookWithStore(() => useVotesView(params({ chamber: 'house' })));
    await waitFor(() => expect(h.result.current.rows).toHaveLength(1));
  });

  test('result filter and margin sort load every House detail', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1), ...detailRoutes(1), ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ result: 'passed', sort: 'margin' })));
    expect(result.current.result).toBe('passed');
    expect(result.current.sort).toBe('margin');
    expect(result.current.wantAll).toBe(true);
    await waitFor(() => expect(result.current.houseLoaded).toBe(3));
    expect(result.current.filtered.every((r) => r.result.toLowerCase().includes('pass') || r.result.toLowerCase().includes('confirm') || r.result.toLowerCase().includes('agreed'))).toBe(true);
    const failed = renderHookWithStore(() => useVotesView(params({ result: 'failed' })));
    await waitFor(() => expect(failed.result.current.loading).toBe(false));
    expect(failed.result.current.result).toBe('failed');
  });

  test('"Map every vote" loads Senate splits and builds party-line points', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1, houseVoteListItem()), ...detailRoutes(1), ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.mapEveryVote());
    expect(result.current.mapAll).toBe(true);
    expect(result.current.mapping).toBe(true);
    await waitFor(() => expect(result.current.mapping).toBe(false));
    const kinds = result.current.points.map((p) => p.row.chamber).sort();
    expect(kinds).toContain('House');
    expect(kinds).toContain('Senate');
    const sen = result.current.points.find((p) => p.row.chamber === 'Senate')!;
    expect(sen).toMatchObject({ d: 1, r: 0, D: [1, 0], R: [0, 1] });
    expect(sen.href).toBe(`/vote/senate/${C}/1/372`);
  });

  test('load every House tally', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1), ...detailRoutes(1), ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ chamber: 'house', session: '1' })));
    act(() => result.current.loadAllHouse());
    expect(result.current.wantAll).toBe(true);
    await waitFor(() => expect(result.current.houseLoaded).toBe(3));
  });

  test('demo key: one House page, no detail lookups, pending is false', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1), ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(stub.callsTo(/house-vote\/\d+\/1\/\d+$/)).toHaveLength(0);
    expect(result.current.pendingHouse(result.current.rows.find((r) => r.chamber === 'House')!)).toBe(false);
    act(() => result.current.mapEveryVote());
    expect(stub.callsTo(/api\/vote\/senate/)).toHaveLength(0);
  });

  test('a House row without a detail is pending', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1, houseVoteListItem()), [`${H}/1/190`]: { delay: 50, body: houseVoteEnvelope() }, ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.rows.some((r) => r.chamber === 'House')).toBe(true));
    const row = result.current.rows.find((r) => r.chamber === 'House')!;
    expect(result.current.pendingHouse(row)).toBe(true);
    expect(result.current.pendingHouse({ ...row, chamber: 'Senate' })).toBe(false);
    await waitFor(() => expect(result.current.houseLoaded).toBe(1));
  });

  test('a failing probe counts as empty; list items without session or roll numbers use the session', async () => {
    clock(secondYear);
    stub = stubFetch({
      [`${H}/2`]: { status: 500, body: { error: 'x' } },
      [`/api/votes/senate/${C}/2`]: { status: 500, body: { error: 'x' } },
      [`${H}/1`]: { body: houseVotesEnvelope([{ congress: C, startDate: '2025-02-01T00:00:00Z' }]) },
      [`${H}/1/0`]: { status: 404, body: {} },
      [`/api/votes/senate/${C}/1`]: { body: senateVoteListEmpty() },
    });
    const { result } = renderHookWithStore(() => useVotesView(params({ sort: 'margin' })));
    await waitFor(() => expect(result.current.session).toBe(1));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(result.current.rows[0]).toMatchObject({ roll: 0, session: 0 });
    await waitFor(() => expect(stub.callsTo(`${H}/1/0`)).toHaveLength(1));
  });

  test('errors from both chambers', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: { status: 500, body: { error: 'house down' } }, [`/api/votes/senate/${C}/1`]: { status: 500, body: { error: 'senate down' } } });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.errors).toHaveLength(2));
    expect(result.current.errors).toEqual(['House roll calls: house down', 'Senate roll calls: senate down']);
  });

  test('navigator actions, hrefs', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1), ...detailRoutes(1), ...senateRoutes(1) });
    const { result, navigator } = renderHookWithStore(() => useVotesView(params({ session: '1', chamber: 'house', result: 'passed', offset: '50' })));
    const opts = { scroll: false };
    act(() => result.current.setSession('2'));
    expect(navigator.push).toHaveBeenLastCalledWith(`/votes?chamber=house&session=2&result=passed`, opts);
    act(() => result.current.setResult('failed'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('result=failed'), opts);
    act(() => result.current.setSort('margin'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('sort=margin'), opts);
    expect(result.current.pageHref(50)).toContain('offset=50');
    act(() => result.current.open({ ...result.current.rows[0]!, chamber: 'Senate', congress: C, session: 1, roll: 5 }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/vote/senate/${C}/1/5`);
    act(() => result.current.openHref('/x'));
    expect(navigator.push).toHaveBeenLastCalledWith('/x');
  });

  test('refresh refetches past the cache and reports refreshing', async () => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1, houseVoteListItem()), ...detailRoutes(1), ...senateRoutes(1) });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.refreshing).toBe(false);
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`${H}/1`).some((c) => c.headers['cache-control'] === 'no-cache')).toBe(true));
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    const h = renderHookWithStore(() => useVotesView(params({ session: '1', chamber: 'house' })));
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    act(() => h.result.current.refresh());
  });

  test('an older Congress keeps ?congress in hrefs; with nothing in session 2 it shows session 1', async () => {
    stub = stubFetch({ '/api/cg/house-vote/118/2': { body: houseVotesEnvelope([]) }, '/api/votes/senate/118/2': { body: senateVoteListEmpty() } });
    const { result } = renderHookWithStore(() => useVotesView(parseVotesParams({ congress: '118' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBe(1);
    expect(result.current.pageHref(0)).toBe('/votes?congress=118');
  });
});

describe('useVotesView filter events', () => {
  const filter = (name: string) => ['filter', { list: 'votes', name }];
  const view = (sp: Record<string, string> = {}) => {
    clock(firstYear);
    stub = stubFetch({ [`${H}/1`]: list(1), ...detailRoutes(1), ...senateRoutes(1) });
    return renderHookWithStore(() => useVotesView(params(sp)));
  };

  test('one event per control, sent before the address changes', () => {
    const { result, navigator, track } = view();
    expect(track).not.toHaveBeenCalled();
    act(() => result.current.setSession('2'));
    expect(track).toHaveBeenLastCalledWith('filter', { list: 'votes', name: 'session' });
    expect(track.mock.invocationCallOrder[0]!).toBeLessThan(navigator.push.mock.invocationCallOrder[0]!);
    act(() => result.current.setResult('failed'));
    act(() => result.current.setSort('margin'));
    expect(track.mock.calls).toEqual(['session', 'result', 'sort'].map(filter));
  });

  test('choosing what a control already shows sends nothing, defaults included', () => {
    const { result, navigator, track } = view({ result: 'bogus', sort: 'bogus' });
    act(() => result.current.setSession('1'));
    act(() => result.current.setResult(''));
    act(() => result.current.setSort(''));
    expect(track).not.toHaveBeenCalled();
    expect(navigator.push).toHaveBeenCalledTimes(3);
  });
});
