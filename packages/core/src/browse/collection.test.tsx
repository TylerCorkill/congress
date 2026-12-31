import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { currentCongress } from '../format';
import { makeStore } from '../store';
import { COLLECTIONS } from './collections';
import { collectionCountLine, HUB, useCollectionView, useHubCounts } from './collection';

let stub: FetchStub;
afterEach(() => stub?.restore());

const C = currentCongress();
const amdt = (n: number, over: object = {}) => ({ congress: C, type: 'HAMDT', number: String(n), ...over });
const amendmentRoutes = () => ({
  [`/api/cg/amendment/${C}`]: { body: { amendments: [amdt(1), amdt(2, { description: 'has one' })], pagination: { count: 120 } } },
  [`/api/cg/amendment/${C}/hamdt`]: { body: { amendments: [amdt(3)], pagination: { count: 1 } } },
  [`/api/cg/amendment/${C}/hamdt/1`]: { body: { amendment: { purpose: 'Detail purpose' } } },
  [`/api/cg/amendment/${C}/hamdt/3`]: { body: { amendment: { purpose: 'Third' } } },
});

describe('useHubCounts', () => {
  beforeEach(() => {
    holdDate();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  // Each counted link's list request, for the 119th Congress.
  const PATHS: Record<string, string> = {
    '/': '/api/cg/bill/119',
    '/?type=law': '/api/cg/law/119',
    '/members': '/api/cg/member/congress/119',
    '/browse/amendments': '/api/cg/amendment/119',
    '/browse/summaries': '/api/cg/summaries/119',
    '/browse/committees': '/api/cg/committee/119',
    '/browse/reports': '/api/cg/committee-report/119',
    '/browse/prints': '/api/cg/committee-print/119',
    '/browse/meetings': '/api/cg/committee-meeting/119',
    '/browse/hearings': '/api/cg/hearing/119',
    '/browse/nominations': '/api/cg/nomination/119',
    '/browse/treaties': '/api/cg/treaty/119',
    '/browse/senate-communications': '/api/cg/senate-communication/119',
    '/browse/daily-record': '/api/cg/daily-congressional-record',
    '/browse/bound-record': '/api/cg/bound-congressional-record',
    '/browse/crs': '/api/cg/crsreport',
    '/browse/house-communications': '/api/cg/house-communication/119',
    '/browse/requirements': '/api/cg/house-requirement',
    '/browse/congresses': '/api/cg/congress',
  };
  const count = (n: number) => ({ body: { pagination: { count: n } } });
  const routes = () => Object.fromEntries(Object.values(PATHS).map((path, i) => [path, count(i)]));
  const settled = () => waitFor(() => expect(stub.calls).toHaveLength(19));
  const hubLinks = HUB.flatMap((s) => s.links.map((l) => l.href));

  test('every link but the three vote ones, from a one-row list request; 0 is a count', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useHubCounts());
    expect(result.current.size).toBe(0);
    await waitFor(() => expect(result.current.size).toBe(19));
    expect([...result.current.keys()].sort()).toEqual(hubLinks.filter((h) => !h.startsWith('/votes')).sort());
    Object.keys(PATHS).forEach((href, i) => expect(result.current.get(href)).toBe(i));
    expect(stub.calls).toHaveLength(19);
    for (const c of stub.calls) expect(c.query.get('limit')).toBe('1');
    expect(stub.callsTo(PATHS['/members']!)[0]!.query.get('currentMember')).toBe('true');
  });

  test('a failed request and a reply with no count leave out only their own', async () => {
    stub = stubFetch({
      ...routes(),
      [PATHS['/']!]: { status: 500, body: { error: 'x' } },
      [PATHS['/browse/reports']!]: { body: { reports: [{}, {}] } },
      [PATHS['/members']!]: { body: {} },
    });
    const { result } = renderHookWithStore(() => useHubCounts());
    await waitFor(() => expect(result.current.size).toBe(16));
    await settled();
    for (const href of ['/', '/browse/reports', '/members']) expect(result.current.has(href)).toBe(false);
  });

  test('all failed: none', async () => {
    stub = stubFetch({ 're:^/api/cg/': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useHubCounts());
    await settled();
    expect(result.current.size).toBe(0);
  });

  test('no requests with the demo key', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useHubCounts(), { store: makeStore({ config: { demoKey: true } }) });
    await act(async () => {});
    expect(result.current.size).toBe(0);
    expect(stub.calls).toEqual([]);
  });

  test('six at a time, and none started after the page is left', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { unmount } = renderHookWithStore(() => useHubCounts());
    await waitFor(() => expect(stub.calls).toHaveLength(6));
    unmount();
    await act(async () => release());
    await act(async () => {});
    expect(stub.calls).toHaveLength(6);
  });
});

describe('collectionCountLine', () => {
  const of = (over: object) => collectionCountLine({ nouns: ['nomination', 'nominations'], shown: 50, total: 2457, ...over });
  test.each([
    [{}, 'Showing 50 of 2,457 nominations'],
    [{ shown: 7 }, 'Showing 7 of 2,457 nominations'],
    [{ shown: 1, total: 1 }, 'Showing 1 of 1 nomination'],
    [{ total: 0, shown: 0 }, ''],
    [{ total: undefined }, 'Showing 50 nominations'],
    [{ total: undefined, shown: 1 }, 'Showing 1 nomination'],
    [{ total: undefined, shown: 0 }, ''],
    [{ matches: 3 }, '3 matches on this page'],
    [{ matches: 1 }, '1 match on this page'],
    [{ matches: 0 }, 'Nothing on this page matches. Try a shorter word.'],
    [{ note: '12 confirmed' }, '12 confirmed'],
    [{ note: '12 confirmed', matches: 2 }, '2 matches on this page'],
  ])('%j reads "%s"', (over, line) => expect(of(over)).toBe(line));

  test('every collection names one of its rows and several', () => {
    for (const col of Object.values(COLLECTIONS)) expect(col.nouns.every(Boolean)).toBe(true);
  });
});

describe('useCollectionView', () => {
  test('loads a page, its details, eyebrow and paging', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result } = renderHookWithStore(() => useCollectionView('amendments', { offset: '50' }));
    expect(result.current.q.loading).toBe(true);
    expect(result.current.paged).toBe(true);
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    const v = result.current;
    expect(v.total).toBe(120);
    expect(v.congress).toBe(C);
    expect(v.sub).toBe('');
    expect(v.offset).toBe(50);
    expect(v.size).toBe(50);
    expect(v.eyebrow).toMatch(/Congress$/);
    expect(v.empty).toContain('No amendments found for the');
    expect(v.clamped).toBe(false);
    expect(v.segmented).toBe(false);
    expect(v.hrefWith({})).toBe('/browse/amendments');
    expect(v.pageHref(0)).toBe('/browse/amendments');
    expect(v.pageHref(100)).toBe('/browse/amendments?offset=100');
    await waitFor(() => expect(result.current.pageDetails.size).toBe(2));
    expect(result.current.details).toBe(result.current.pageDetails);
    expect(stub.callsTo(`/api/cg/amendment/${C}/hamdt/2`)).toHaveLength(1);
  });

  test('a valid sub-filter, other congress and size', async () => {
    stub = stubFetch({ ...amendmentRoutes(), '/api/cg/amendment/118/hamdt': { body: { amendments: [], pagination: { count: 0 } } } });
    const { result, navigator } = renderHookWithStore(() => useCollectionView('amendments', { type: 'hamdt', congress: '118' }));
    expect(result.current.sub).toBe('hamdt');
    expect(result.current.congress).toBe(118);
    expect(result.current.hrefWith({ offset: 20 })).toBe('/browse/amendments?congress=118&type=hamdt&offset=20');
    await waitFor(() => expect(result.current.q.loading).toBe(false));
    expect(result.current.paged).toBe(false);
    act(() => result.current.pickSub('samdt', { scroll: false }));
    expect(navigator.push).toHaveBeenCalledWith('/browse/amendments?congress=118&type=samdt', { scroll: false });
  });

  test('invalid sub and congress params fall back; a Congress before the collection starts is clamped', async () => {
    stub = stubFetch({ '/api/cg/house-vote/115': { body: { houseRollCallVotes: [], pagination: { count: 0 } } }, [`/api/cg/amendment/${C}`]: { body: { amendments: [] } } });
    const hv = renderHookWithStore(() => useCollectionView('house-votes', { session: '9', congress: '100' }));
    expect(hv.result.current.sub).toBe('');
    expect(hv.result.current.congress).toBe(115);
    expect(hv.result.current.clamped).toBe(true);
    expect(hv.result.current.segmented).toBe(true);
    const a = renderHookWithStore(() => useCollectionView('amendments', { congress: '9999', type: 'bogus' }));
    expect(a.result.current.congress).toBe(C);
    expect(a.result.current.sub).toBe('');
    await waitFor(() => expect(hv.result.current.q.loading).toBe(false));
  });

  test('segmented controls for short chamber filters; sortPage orders the rows', async () => {
    stub = stubFetch({
      [`/api/cg/committee/${C}`]: { body: { committees: [{ systemCode: 'b', chamber: 'Senate', name: 'B' }, { systemCode: 'a', chamber: 'House', name: 'A' }], pagination: { count: 2 } } },
    });
    const { result } = renderHookWithStore(() => useCollectionView('committees', {}));
    expect(result.current.segmented).toBe(true);
    expect(result.current.size).toBe(250);
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.items.map((i) => (i as { systemCode: string }).systemCode)).toEqual(['a', 'b']);
  });

  test('collections without a Congress filter have a plain eyebrow', async () => {
    stub = stubFetch({ '/api/cg/crsreport': { body: { CRSReports: [{ id: 'R1' }], pagination: { count: 1 } } } });
    const { result } = renderHookWithStore(() => useCollectionView('crs', { congress: '118' }));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.congress).toBe(0);
    expect(result.current.eyebrow).toBe('Record');
    expect(result.current.empty).toBe('No crs reports found.');
    expect(result.current.hrefWith({})).toBe('/browse/crs');
  });

  test('a chart subset replaces the page, clearing it signals the chart', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result } = renderHookWithStore(() => useCollectionView('amendments', {}));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    const picked = [amdt(3)];
    act(() => result.current.showItems(picked, 'Three'));
    expect(result.current.shownItems).toBe(picked);
    expect(result.current.subset).toEqual({ items: picked, note: 'Three' });
    expect(result.current.empty).toBe('Nothing here.');
    expect(result.current.paged).toBe(false);
    await waitFor(() => expect(result.current.details.has(`${C}-hamdt-3`)).toBe(true));
    expect(result.current.details).not.toBe(result.current.pageDetails);
    act(() => result.current.showItems(null));
    expect(result.current.subset).toBeNull();
    act(() => result.current.showItems(picked));
    expect(result.current.subset?.note).toBe('');
    expect(result.current.clearSignal).toBe(0);
    act(() => result.current.clearSubset());
    expect(result.current.subset).toBeNull();
    expect(result.current.clearSignal).toBe(1);
    act(() => result.current.setFilter('x'));
    expect(result.current.filter).toBe('x');
  });

  test('refresh drops the subset and reloads with no-cache', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result } = renderHookWithStore(() => useCollectionView('amendments', {}));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.showItems([amdt(3)]));
    act(() => result.current.refresh());
    expect(result.current.subset).toBeNull();
    await waitFor(() => expect(stub.callsTo(`/api/cg/amendment/${C}`).some((c) => c.headers['cache-control'] === 'no-cache')).toBe(true));
  });

  test('demo key: rows are not enriched', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result } = renderHookWithStore(() => useCollectionView('amendments', {}), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(stub.callsTo(/amendment\/\d+\/hamdt\/\d+$/)).toHaveLength(0);
  });

  test('errors surface on the query', async () => {
    stub = stubFetch({ [`/api/cg/amendment/${C}`]: { status: 500, body: { error: 'down' } } });
    const { result } = renderHookWithStore(() => useCollectionView('amendments', {}));
    await waitFor(() => expect(result.current.q.error?.message).toBe('down'));
    expect(result.current.total).toBe(0);
  });

  test('records and the count line: none while loading, then the page, then the filter', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result } = renderHookWithStore(() => useCollectionView('amendments', {}));
    expect(result.current.countLine).toBe('');
    expect(result.current.records).toEqual([]);
    await waitFor(() => expect(result.current.records[0]?.title).toBe('Detail purpose'));
    expect(result.current.countLine).toBe('Showing 2 of 120 amendments');
    expect(result.current.records.map((r) => r.number)).toEqual(['H.Amdt. 1', 'H.Amdt. 2']);
    expect(result.current.records[1]).toMatchObject({ href: `/amendment/${C}/hamdt/2`, title: 'has one', testID: 'collection-row' });
    act(() => result.current.setFilter(' has one '));
    expect(result.current.countLine).toBe('1 match on this page');
    expect(result.current.records).toHaveLength(1);
    act(() => result.current.setFilter('zzz'));
    expect(result.current.countLine).toBe('Nothing on this page matches. Try a shorter word.');
  });

  test('another page keeps the rows before it until its own are in, and drops the filter and subset', async () => {
    stub = stubFetch(amendmentRoutes());
    const { result, rerender } = renderHookWithStore((p: Record<string, string>) => useCollectionView('amendments', p), { initialProps: {} });
    await waitFor(() => expect(result.current.records).toHaveLength(2));
    act(() => {
      result.current.setFilter('has');
      result.current.showItems([amdt(3)], 'Three');
    });
    const release = stub.hold();
    rerender({ offset: '50' });
    expect(result.current.filter).toBe('');
    expect(result.current.subset).toBeNull();
    expect(result.current.stale).toBe(true);
    expect(result.current.records).toHaveLength(2);
    expect(result.current.items).toEqual([]);
    expect(result.current.listTotal).toBe(120);
    expect(result.current.paged).toBe(true);
    expect(result.current.countLine).toBe('Showing 2 of 120 amendments');
    await act(async () => release());
    await waitFor(() => expect(result.current.stale).toBe(false));
  });

  test('a list congress.gov gives no count for is not said to be "of" any number', async () => {
    stub = stubFetch({ '/api/cg/crsreport': { body: { CRSReports: [{ id: 'R1' }] } } });
    const { result } = renderHookWithStore(() => useCollectionView('crs', {}), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.countLine).toBe('Showing 1 report'));
  });
});
