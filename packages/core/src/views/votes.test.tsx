import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteEnvelope, houseVoteListItem, houseVoteListItemAmendment, houseVoteListItemSparse, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember, senateVoteList, senateVoteListEmpty } from '@congress/test-utils/fixtures/senate';
import { currentCongress, congressFirstYear, ordinal } from '../format';
import { parseVotesParams } from '../routeParams';
import { HOUSE_VOTES_SINCE, useVotesView, VOTES_PAGE } from './votes';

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
    stub = stubFetch({ [`${H}/1`]: list(1, houseVoteListItem()), [`${H}/1/190`]: { body: houseVoteEnvelope() }, ...senateRoutes(1) });
    const release = stub.hold(`${H}/1/190`);
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.rows.some((r) => r.chamber === 'House')).toBe(true));
    const row = result.current.rows.find((r) => r.chamber === 'House')!;
    expect(result.current.pendingHouse(row)).toBe(true);
    expect(result.current.pendingHouse({ ...row, chamber: 'Senate' })).toBe(false);
    release();
    await waitFor(() => expect(result.current.houseLoaded).toBe(1));
  });

  test('an empty probe; list items without session or roll numbers use the session', async () => {
    clock(secondYear);
    stub = stubFetch({
      [`${H}/2`]: { body: houseVotesEnvelope([]) },
      [`/api/votes/senate/${C}/2`]: { body: senateVoteListEmpty() },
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

describe('useVotesView: the "This year" frame, failures and filters', () => {
  const houseVotes = () => list(1, houseVoteListItem(), houseVoteListItemAmendment({ startDate: '2025-07-09T12:00:00-04:00' }));
  const both = () => ({ [`${H}/1`]: houseVotes(), ...detailRoutes(1), ...senateRoutes(1) });
  const ready = async (sp: Record<string, string> = {}, config?: { demoKey: boolean }) => {
    const r = renderHookWithStore(() => useVotesView(params({ session: '1', ...sp })), config ? { config } : {});
    await waitFor(() => expect(r.result.current.loading).toBe(false));
    return r;
  };

  test('counts and the latest date come from the lists alone, whatever the filters', async () => {
    clock(firstYear);
    stub = stubFetch(both());
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1', result: 'failed' })));
    expect(result.current.thisYear).toEqual({ title: 'This year' });
    expect(result.current.countLine).toBe('');
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.thisYear).toEqual({ title: 'This year', house: 2, senate: 2, latest: 'Jul 15' });
    expect(stub.callsTo(`${H}/1`)).toHaveLength(1);
    expect(stub.callsTo(`/api/votes/senate/${C}/1`)).toHaveLength(1);
  });

  test('one chamber gives that chamber alone', async () => {
    clock(firstYear);
    stub = stubFetch(both());
    expect((await ready({ chamber: 'house' })).result.current.thisYear).toEqual({ title: 'This year', house: 2, latest: 'Jul 9' });
    expect((await ready({ chamber: 'senate' })).result.current.thisYear).toEqual({ title: 'This year', senate: 2, latest: 'Jul 15' });
  });

  test('a failed list gives no count and no latest date', async () => {
    clock(firstYear);
    stub = stubFetch({ ...both(), [`/api/votes/senate/${C}/1`]: { status: 500, body: { error: 'x' } } });
    const a = await ready();
    await waitFor(() => expect(a.result.current.thisYear).toEqual({ title: 'This year', house: 2 }));
    stub.restore();
    stub = stubFetch({ ...both(), [`${H}/1`]: { status: 500, body: { error: 'x' } } });
    const b = await ready();
    expect(b.result.current.thisYear).toEqual({ title: 'This year', senate: 2 });
  });

  test('empty lists count 0 with no latest date; a past session is titled by its year', async () => {
    stub = stubFetch({ '/api/cg/house-vote/118/1': { body: houseVotesEnvelope([]) }, '/api/votes/senate/118/1': { body: senateVoteListEmpty() } });
    const { result } = renderHookWithStore(() => useVotesView(parseVotesParams({ congress: '118', session: '1' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.thisYear).toEqual({ title: '2023', house: 0, senate: 0 });
  });

  test('the demo key counts from pagination.count and gives no latest date for a part of the list', async () => {
    clock(firstYear);
    stub = stubFetch({
      ...both(),
      [`${H}/1`]: { body: houseVotesEnvelope([houseVoteListItem({ congress: C })], { pagination: { count: 355, next: 'x' } as never }) },
    });
    const { result } = await ready({}, { demoKey: true });
    expect(result.current.thisYear).toEqual({ title: 'This year', house: 355, senate: 2 });
    expect(stub.callsTo(`${H}/1`)).toHaveLength(1);
  });

  test('the map before, while and after loading; failures, then a retry', async () => {
    clock(firstYear);
    let up = false;
    const down = { status: 500, body: { error: 'x' } };
    stub = stubFetch({
      ...both(),
      [`${H}/1/191`]: () => (up ? { body: houseVoteEnvelope() } : down),
      [`/api/vote/senate/${C}/1/371`]: () => (up ? { body: rollCall({ members: [voteMember({ party: 'D' })] }) } : down),
    });
    const { result } = await ready();
    await waitFor(() => expect(result.current.failedCount).toBe(1));
    expect(result.current.mapAll).toBe(false);
    expect(result.current.mapping).toBe(false);
    const release = stub.hold(/api\/vote\/senate/);
    act(() => result.current.mapEveryVote());
    expect(result.current.mapping).toBe(true);
    release();
    await waitFor(() => expect(result.current.mapping).toBe(false));
    // House 191 and Senate 371 failed; House 190 and Senate 372 have dots.
    expect(result.current.failedCount).toBe(2);
    expect(result.current.points).toHaveLength(2);
    expect(result.current.mapTotal).toBe(4);

    up = true;
    const before = stub.callsTo(`${H}/1/190`).length;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.points).toHaveLength(3));
    expect(result.current.failedCount).toBe(0);
    expect(stub.callsTo(`${H}/1/190`)).toHaveLength(before);
    // Senate 371 has no Republican vote: no dot, and it leaves the total.
    await waitFor(() => expect(result.current.mapTotal).toBe(3));
  });

  test('a retry that fails again is counted again; pull to refresh retries too', async () => {
    clock(firstYear);
    stub = stubFetch({ ...both(), [`${H}/1/191`]: { status: 500, body: { error: 'x' } } });
    const { result } = await ready({ chamber: 'house' });
    act(() => result.current.loadAllHouse());
    const calls = () => stub.callsTo(`${H}/1/191`).length;
    await waitFor(() => expect(result.current.failedCount).toBe(1));
    expect(calls()).toBe(1);
    act(() => result.current.retry());
    await waitFor(() => expect(calls()).toBe(2));
    await waitFor(() => expect(result.current.failedCount).toBe(1));
    act(() => result.current.refresh());
    await waitFor(() => expect(calls()).toBe(3));
  });

  test('a change of Congress, session or chamber reuses no details and starts no map requests', async () => {
    clock(secondYear);
    const routes = {
      ...both(),
      [`${H}/2`]: list(2, houseVoteListItem()),
      ...detailRoutes(2),
      ...senateRoutes(2),
      '/api/cg/house-vote/118/1': { body: houseVotesEnvelope([houseVoteListItem({ congress: 118, sessionNumber: 1 })]) },
      '/api/cg/house-vote/118/1/190': { status: 404, body: {} },
      '/api/votes/senate/118/1': { body: senateVoteList() },
    };
    stub = stubFetch(routes);
    const { result, rerender } = renderHookWithStore((sp: Record<string, string>) => useVotesView(parseVotesParams(sp)), { initialProps: { congress: String(C), session: '1' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      result.current.mapEveryVote();
      result.current.loadAllHouse();
    });
    await waitFor(() => expect(result.current.points.length).toBeGreaterThan(0));
    const senateCalls = () => stub.callsTo(/api\/vote\/senate/).length;
    const before = senateCalls();
    for (const next of [{ congress: String(C), session: '2' }, { congress: String(C), session: '2', chamber: 'senate' }, { congress: '118', session: '1' }]) {
      rerender(next);
      expect(result.current.mapAll).toBe(false);
      expect(result.current.wantAll).toBe(false);
      await waitFor(() => expect(result.current.loading).toBe(false));
    }
    await waitFor(() => expect(stub.callsTo('/api/cg/house-vote/118/1/190')).toHaveLength(1));
    // 118th, House 190: the current Congress's detail for the same roll call isn't used.
    await waitFor(() => expect(result.current.failedCount).toBe(1));
    expect(result.current.points).toEqual([]);
    expect(senateCalls()).toBe(before);
  });

  test('setChamber keeps Congress, session, result and sort, and resets the page', async () => {
    stub = stubFetch({ '/api/cg/house-vote/118/2': { body: houseVotesEnvelope([]) }, '/api/votes/senate/118/2': { body: senateVoteListEmpty() } });
    const { result, navigator } = renderHookWithStore(() => useVotesView(parseVotesParams({ congress: '118', session: '2', result: 'passed', sort: 'margin', offset: '50' })));
    act(() => result.current.setChamber('house'));
    expect(navigator.push).toHaveBeenLastCalledWith('/votes?chamber=house&congress=118&session=2&result=passed&sort=margin', { scroll: false });
    expect(result.current.listHeading).toBe('Closest votes');
    expect(result.current.intro).toContain('closest first');
  });

  test('the page filter and the count line', async () => {
    clock(firstYear);
    stub = stubFetch(both());
    const { result } = await ready({ chamber: 'senate' });
    expect(result.current.listHeading).toBe('Latest votes');
    expect(result.current.isFiltered).toBe(false);
    expect(result.current.countLine).toBe(`Showing 2 of 2 votes in the ${ordinal(C)} Congress, 1st session`);
    act(() => result.current.setPageFilter(' jane roe '));
    expect(result.current.isFiltered).toBe(true);
    expect(result.current.items.map((r) => r.roll)).toEqual([372]);
    expect(result.current.countLine).toBe('1 match on this page');
    act(() => result.current.setPageFilter('senate vote'));
    expect(result.current.countLine).toBe('2 matches on this page');
    act(() => result.current.setPageFilter('zzz'));
    expect(result.current.countLine).toBe('Nothing on this page matches. Try a shorter word.');
    const failed = await ready({ chamber: 'senate', result: 'passed' });
    expect(failed.result.current.isFiltered).toBe(true);
    expect(failed.result.current.countLine).toContain('matching votes');
  });
});

test('a House list with no pagination counts its items', async () => {
  stub = stubFetch({ '/api/cg/house-vote/118/1': { body: { houseRollCallVotes: [{ congress: 118, sessionNumber: 1, rollCallNumber: 1, startDate: '' }] } }, '/api/cg/house-vote/118/1/1': { status: 500, body: {} } });
  const { result } = renderHookWithStore(() => useVotesView(parseVotesParams({ congress: '118', session: '1', chamber: 'house' })));
  await waitFor(() => expect(result.current.thisYear).toEqual({ title: '2023', house: 1 }));
});

describe('useVotesView before the 115th Congress', () => {
  const old = (sp: Record<string, string> = {}) => parseVotesParams({ congress: '114', ...sp });
  const routes = () => ({ '/api/votes/senate/114/2': { body: senateVoteList() } });

  test('both chambers: the House list is never asked for; the Senate is listed, counted and dated', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useVotesView(old()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(stub.calls.filter((c) => c.path.includes('house-vote'))).toEqual([]);
    expect(result.current.errors).toEqual([]);
    expect(result.current.intro).toBe(`Every recorded vote in the Senate, newest first. ${HOUSE_VOTES_SINCE}`);
    expect(result.current.rows.map((r) => r.chamber)).toEqual(['Senate', 'Senate']);
    expect(result.current.countLine).toBe('Showing 2 of 2 votes in the 114th Congress, 2nd session');
    expect(result.current.thisYear).toMatchObject({ title: '2016', senate: 2, latest: expect.any(String) });
    expect(result.current.thisYear.house).toBeUndefined();
    expect(result.current.mapTotal).toBe(2);
    expect(result.current.noVotes).toBe(false);
  });

  test('House only: nothing is asked for and the words say why', async () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useVotesView(old({ chamber: 'house', sort: 'margin' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(stub.calls).toEqual([]);
    expect(result.current).toMatchObject({ noVotes: true, session: 2, intro: '', listHeading: 'Closest votes', emptyText: HOUSE_VOTES_SINCE, countLine: '', errors: [], rows: [] });
    expect(result.current.thisYear).toEqual({ title: '2016' });
  });

  test('the Senate alone says nothing about the House', () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useVotesView(old({ chamber: 'senate' })));
    expect(result.current.intro).toBe('Every recorded vote in the House and Senate, newest first.');
  });
});

describe('useVotesView: titles', () => {
  const bill = (title: string) => ({ body: { bill: { title }, request: {} } });
  const two = () => ({
    [`${H}/1`]: list(1, houseVoteListItem(), houseVoteListItem({ rollCallNumber: 189 })),
    [`${H}/1/190`]: { body: houseVoteEnvelope() },
    [`${H}/1/189`]: { status: 500, body: { error: 'x' } },
    ...senateRoutes(1),
  });
  const B = `/api/cg/bill/${C}/hr/1`;

  test('one lookup per bill, shared by House and Senate rows; the page filter matches the title', async () => {
    clock(firstYear);
    stub = stubFetch({ ...two(), [B]: bill('Lower Energy Costs Act') });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.items.filter((r) => r.title === 'Lower Energy Costs Act')).toHaveLength(3));
    expect(stub.callsTo(B)).toHaveLength(1);
    expect(result.current.items.find((r) => r.number === 'House vote 189')).toMatchObject({ totals: 'none', totalsNote: 'Could not be loaded' });
    act(() => result.current.setPageFilter('energy costs'));
    expect(result.current.items).toHaveLength(3);
    expect(result.current.countLine).toBe('3 matches on this page');
  });

  test('a failed or missing title shows the measure, and a retry looks again', async () => {
    clock(firstYear);
    let reply: { status?: number; body: unknown } = { body: { request: {} } };
    stub = stubFetch({ ...two(), [B]: () => reply });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1', chamber: 'house' })));
    await waitFor(() => expect(stub.callsTo(B)).toHaveLength(1));
    expect(result.current.items.map((r) => r.title)).toEqual(['H.R. 1', 'H.R. 1']);
    // A 200 without a title is kept by the store; an error is asked for again.
    stub.restore();
    reply = { status: 500, body: { error: 'x' } };
    stub = stubFetch({ ...two(), [B]: () => reply });
    const again = renderHookWithStore(() => useVotesView(params({ session: '1', chamber: 'house' })));
    await waitFor(() => expect(stub.callsTo(B)).toHaveLength(1));
    reply = bill('Found');
    act(() => again.result.current.retry());
    await waitFor(() => expect(again.result.current.items[0]!.title).toBe('Found'));
  });

  test('the demo key makes no title lookup', async () => {
    clock(firstYear);
    stub = stubFetch({ ...two(), [B]: bill('Nope') });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items.find((r) => r.chamber === 'House')).toMatchObject({ title: 'H.R. 1', question: 'Yea-and-Nay vote', totals: 'none', totalsNote: 'Needs an API key' });
    expect(stub.callsTo(B)).toHaveLength(0);
  });
});

describe('useVotesView: an empty or failed list', () => {
  test('has no count line', async () => {
    clock(firstYear);
    stub = stubFetch({ 're:^/api/': { status: 500, body: { error: 'down' } } });
    const { result } = renderHookWithStore(() => useVotesView(params({ session: '1' })));
    await waitFor(() => expect(result.current.errors).toHaveLength(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.countLine).toBe('');
    act(() => result.current.setPageFilter('x'));
    expect(result.current.countLine).toBe('');
  });

  test.each(['senate', 'house'])('a failed %s session 2 says so and can be tried again, not session 1', async (chamber) => {
    clock(secondYear);
    const down = { status: 500, body: { error: 'down' } };
    const at = chamber === 'senate' ? `/api/votes/senate/${C}/2` : `${H}/2`;
    let reply: { status?: number; body: unknown } = down;
    stub = stubFetch({
      [at]: () => reply,
      [`${H}/1`]: list(1, houseVoteListItem()),
      [`/api/votes/senate/${C}/1`]: { body: senateVoteList() },
      ...detailRoutes(1),
    });
    const { result } = renderHookWithStore(() => useVotesView(params({ chamber })));
    await waitFor(() => expect(result.current.errors).toHaveLength(1));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBe(2);
    expect(result.current.rows).toEqual([]);
    // the retry finds session 2 empty: today's fallback
    reply = { body: chamber === 'senate' ? senateVoteListEmpty() : houseVotesEnvelope([]) };
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.session).toBe(1));
    await waitFor(() => expect(result.current.rows.length).toBeGreaterThan(0));
    expect(result.current.errors).toEqual([]);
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
    act(() => result.current.setChamber('house'));
    expect(track.mock.calls).toEqual(['session', 'result', 'sort', 'chamber'].map(filter));
  });

  test('choosing what a control already shows sends nothing, defaults included', () => {
    const { result, navigator, track } = view({ result: 'bogus', sort: 'bogus' });
    act(() => result.current.setSession('1'));
    act(() => result.current.setResult(''));
    act(() => result.current.setSort(''));
    act(() => result.current.setChamber(''));
    expect(track).not.toHaveBeenCalled();
    expect(navigator.push).toHaveBeenCalledTimes(4);
  });

  test('the page filter box sends one text event, without the text', () => {
    const { result, track } = view();
    act(() => result.current.setPageFilter(''));
    expect(track).not.toHaveBeenCalled();
    for (const s of ['s', 'sm', '', 'j']) act(() => result.current.setPageFilter(s));
    expect(track.mock.calls).toEqual([filter('text')]);
  });
});
