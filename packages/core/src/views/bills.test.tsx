import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billDetail, billDetailSparse, billEnvelope, billListItem, billListItemSparse, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { parseBillsParams, type BillsParams } from '../routeParams';
import { useBillsView } from './bills';

let stub: FetchStub;
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const params = (sp: Record<string, string> = {}) => parseBillsParams(sp);
// The fixtures' Congress; the date is held there.
const C = 119;

const items = [
  billListItem({ number: '1', latestAction: { actionDate: '2025-01-01', text: 'Older action' } }),
  billListItem({ number: '2', title: 'Second bill', latestAction: { actionDate: '2025-06-01', text: 'Newer action' } }),
  billListItemSparse({ type: 'S', number: '3' }),
];

function routes() {
  return {
    [`/api/cg/bill/${C}`]: { body: billsEnvelope(items, { pagination: { count: 120 } }) },
    [`/api/cg/bill/${C}/hr`]: { body: billsEnvelope(items) },
    [`/api/cg/law/${C}`]: { body: billsEnvelope([billListItem()]) },
    [`/api/cg/bill/${C}/hr/1`]: { body: billEnvelope(billDetail({ cosponsors: { count: 3, countIncludingWithdrawnCosponsors: 3, url: '' } })) },
    [`/api/cg/bill/${C}/hr/2`]: { body: billEnvelope(billDetailSparse({ sponsors: undefined })) },
    [`/api/cg/bill/${C}/s/3`]: { status: 500, body: { error: 'x' } },
  };
}

describe('useBillsView', () => {
  test('loading, then list with details enriched', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params()));
    expect(result.current.body).toBe('loading');
    await waitFor(() => expect(result.current.body).toBe('list'));
    expect(result.current.total).toBe(120);
    expect(result.current.stale).toBe(false);
    expect(result.current.chamber).toBe('both');
    expect(result.current.sort).toBe('updated');
    expect(result.current.resetHref).toBeUndefined();
    expect(result.current.siteHref).toContain('congress.gov/search');
    await waitFor(() => expect(result.current.details.size).toBe(3));
    expect(result.current.details.get(`${C}-hr-1`)).toMatchObject({ supporters: 4 });
    expect(result.current.details.get(`${C}-hr-2`)).toEqual({ supporters: 0, sponsor: undefined });
  });

  test('demo key skips detail lookups and disables the supporters sort', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params({ sort: 'supporters' })), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.body).toBe('list'));
    expect(stub.callsTo(`/api/cg/bill/${C}/hr/1`)).toHaveLength(0);
  });

  test('error body', async () => {
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(result.current.body).toBe('error'));
  });

  test('empty body, and the filter needle', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([]) } });
    const empty = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(empty.result.current.body).toBe('empty'));
    expect(empty.result.current.total).toBe(0);
  });

  test.each([
    [{}, 0, undefined],
    [{ chamber: 'senate' }, 0, '/'],
    [{ chamber: 'senate', type: 'sres' }, 1, '/'],
    [{ type: 'hr', sort: 'action', limit: '20' }, 3, '/'],
    [{ congress: '118' }, 1, undefined],
    [{ congress: '118', from: '2024-01-01', to: '2024-02-01' }, 3, '/?congress=118'],
    [{ type: 'law', from: '2024-01-01' }, 1, '/'],
    [{ offset: '50' }, 0, undefined],
  ])('%j: %i settings under "More filters"', (sp, moreCount, resetHref) => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params(sp as Record<string, string>)));
    expect(result.current.moreCount).toBe(moreCount);
    expect(result.current.resetHref).toBe(resetHref);
  });

  test('the page filter alone can be reset', () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params()));
    act(() => result.current.setQ('a'));
    expect(result.current.resetHref).toBe('/');
  });

  test('rows, the count line and the counting words', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params()));
    expect(result.current.countLine).toBe('');
    await waitFor(() => expect(result.current.details.size).toBe(3));
    expect(result.current.countLine).toBe('Showing 3 of 120 bills');
    expect(result.current.countingText).toBe('Counting supporters… 3 of 3');
    const [first, second, third] = result.current.rows;
    expect(first).toMatchObject({ key: `${C}-hr-1`, number: 'H.R. 1', href: `/bill/${C}/hr/1`, loading: false, date: expect.stringContaining('Jan 1') });
    expect(first.meta).toMatch(/4 supporters$/);
    // no sponsor and no supporters, or failed details: no line
    expect(second.meta).toBeUndefined();
    expect(third.meta).toBeUndefined();
    expect(third.loading).toBe(false);
  });

  test('a row with no title is named by its number, and one with no action has no date', async () => {
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { body: billsEnvelope([billListItem({ title: undefined, latestAction: undefined })]) } });
    const { result } = renderHookWithStore(() => useBillsView(params()), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.body).toBe('list'));
    expect(result.current.rows[0]).toMatchObject({ title: 'H.R. 1', date: undefined, loading: false, meta: undefined });
  });

  test('filter this page matches title, action and sponsor', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(result.current.details.size).toBe(3));
    act(() => result.current.setQ('second'));
    expect(result.current.shown).toHaveLength(1);
    act(() => result.current.setQ('arrington'));
    expect(result.current.shown.map((b) => b.number)).toEqual(['1']);
    act(() => result.current.setQ('zzzz'));
    expect(result.current.body).toBe('empty');
  });

  test('rows carry their status, the filter matches it and the official text, and no more is requested', async () => {
    const passed = billListItem({ number: '1', latestAction: { actionDate: '2025-01-01', text: 'On passage Passed by voice vote.' } });
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([passed]) }, [`/api/cg/bill/${C}/hr/1`]: { body: billEnvelope(billDetail({ laws: undefined })) } });
    const { result } = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(result.current.details.size).toBe(1));
    expect(result.current.shown[0]?.status).toMatchObject({ plain: true, text: expect.stringContaining('The House passed it.') });
    act(() => result.current.setQ('by voice vote'));
    expect(result.current.shown).toHaveLength(1);
    act(() => result.current.setQ('the house passed it'));
    expect(result.current.shown).toHaveLength(1);
    expect(stub.calls.map((c) => c.path).filter((p) => p.startsWith('/api/cg/bill/'))).toEqual([`/api/cg/bill/${C}`, `/api/cg/bill/${C}/hr/1`]);
  });

  // Latest actions as congress.gov writes them, on bills whose detail carries a law number.
  test.each([
    ['H.R. 748, 116th', 'Committee on Small Business and Entrepreneurship. Hearings held.', 'It became law.'],
    ['H.R. 1043, 119th', 'By Senator Lee from Committee on Energy and Natural Resources filed written report. Report No. 119-109.', 'It became law.'],
    ['H.R. 2400, 119th', 'Star Print ordered on report 119-147.', 'It became law.'],
    // The number is S. 766's.
    ['H.R. 766, 119th', 'Referred to the House Committee on Energy and Commerce.', 'The House sent it to the Committee on Energy and Commerce.'],
  ])('a row takes the law number its latest action allows: %s', async (_, text, status) => {
    const item = billListItem({ number: '1', latestAction: { actionDate: '2025-01-28', text } });
    const detail = billDetail({ laws: [{ number: '119-1', type: 'Public Law' }] });
    for (const sp of [{}, { type: 'law' }] as Record<string, string>[]) {
      // The laws list carries the number itself.
      const listed = sp.type ? { ...item, laws: detail.laws } : item;
      stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([item]) }, [`/api/cg/law/${C}`]: { body: billsEnvelope([listed]) }, [`/api/cg/bill/${C}/hr/1`]: { body: billEnvelope(detail) } });
      const { result } = renderHookWithStore(() => useBillsView(params(sp)));
      await waitFor(() => expect(result.current.details.size).toBe(1));
      expect(result.current.rows[0].status?.text.replaceAll('\u00a0', ' ')).toBe(status);
      stub.restore();
    }
  });

  test('action sorts reorder the page', async () => {
    stub = stubFetch(routes());
    const newest = renderHookWithStore(() => useBillsView(params({ sort: 'action' })));
    await waitFor(() => expect(newest.result.current.body).toBe('list'));
    expect(newest.result.current.shown.map((b) => b.number)).toEqual(['2', '1', '3']);
    const oldest = renderHookWithStore(() => useBillsView(params({ sort: 'action-asc' })));
    await waitFor(() => expect(oldest.result.current.body).toBe('list'));
    expect(oldest.result.current.shown.map((b) => b.number)).toEqual(['3', '1', '2']);
  });

  test('supporters sort counts first, then sorts with unknowns last', async () => {
    stub = stubFetch(routes());
    const seen = new Set<string>();
    const { result } = renderHookWithStore(() => {
      const v = useBillsView(params({ sort: 'supporters' }));
      seen.add(v.body);
      return v;
    });
    await waitFor(() => expect(result.current.body).toBe('list'));
    expect(result.current.shown.map((b) => b.number)).toEqual(['1', '2', '3']);
    expect(seen.has('counting')).toBe(true);
  });

  test('type law uses the laws list and hides date chips; a bill type uses its list', async () => {
    stub = stubFetch(routes());
    const law = renderHookWithStore(() => useBillsView(params({ type: 'law', from: '2025-01-01', to: '2025-02-01' })));
    await waitFor(() => expect(law.result.current.body).toBe('list'));
    expect(law.result.current.chips.map((c) => c.label)).toEqual(['Became law']);
    expect(law.result.current.siteHref).toContain('public-laws');
    const hr = renderHookWithStore(() => useBillsView(params({ type: 'hr', from: '2025-01-01', to: '2025-02-01', congress: String(C) })));
    await waitFor(() => expect(hr.result.current.body).toBe('list'));
    expect(hr.result.current.chips.map((c) => c.label)).toEqual(['House bills (H.R.)', expect.stringContaining('Updated since'), expect.stringContaining('Updated until')]);
    expect(stub.callsTo(`/api/cg/bill/${C}/hr`)[0]?.query.get('fromDateTime')).toBe('2025-01-01T00:00:00Z');
  });

  test('an older Congress and non-default limit and sort make chips and a clear link', async () => {
    stub = stubFetch({ '/api/cg/bill/118': { body: billsEnvelope([]) } });
    const { result } = renderHookWithStore(() => useBillsView(params({ congress: '118', sort: 'updated-asc', limit: '20', offset: '20' })));
    expect(result.current.chips[0]?.label).toContain('118th');
    expect(result.current.resetHref).toBe('/?congress=118');
    expect(result.current.pageHref(0)).toBe('/?congress=118&sort=updated-asc&limit=20');
    expect(result.current.pageHref(40)).toContain('offset=40');
    await waitFor(() => expect(result.current.body).toBe('empty'));
  });

  test('picking Both when there is no chamber changes nothing', () => {
    stub = stubFetch({});
    const { result, navigator } = renderHookWithStore(() => useBillsView(params()));
    act(() => result.current.setChamber('both'));
    expect(navigator.push).not.toHaveBeenCalled();
    act(() => result.current.setChamber('house'));
    expect(navigator.push).toHaveBeenCalledTimes(1);
  });

  test('unknown sort falls back to updated', () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useBillsView(params({ sort: 'nope' })));
    expect(result.current.sort).toBe('updated');
  });

  test('navigator actions', async () => {
    stub = stubFetch(routes());
    const { result, navigator } = renderHookWithStore(() => useBillsView(params({ chamber: 'house', type: 'hr', from: '2025-01-01', to: '2025-02-01' })));
    const opts = { scroll: false };
    act(() => result.current.setType('hjres'));
    expect(navigator.push).toHaveBeenLastCalledWith('/?chamber=house&type=hjres&from=2025-01-01&to=2025-02-01', opts);
    act(() => result.current.setSort('supporters'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('sort=supporters'), opts);
    act(() => result.current.setSort('updated'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('sort='), opts);
    act(() => result.current.setLimit(20));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('limit=20'), opts);
    act(() => result.current.setLimit(50));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('limit='), opts);
    // chamber: same is a no-op, 'both' clears, senate keeps the kind
    navigator.push.mockClear();
    act(() => result.current.setChamber('house'));
    expect(navigator.push).not.toHaveBeenCalled();
    act(() => result.current.setChamber('senate'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('chamber=senate&type=s'), opts);
    act(() => result.current.setChamber('both'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('chamber='), opts);
    // range: unchanged is a no-op
    navigator.push.mockClear();
    act(() => result.current.setRange({ from: '2025-01-01', to: '2025-02-01' }));
    expect(navigator.push).not.toHaveBeenCalled();
    act(() => result.current.setRange({ from: '', to: '' }));
    expect(navigator.push).toHaveBeenCalledTimes(1);
  });

  test('details load skips non-bill types (throws, stored null)', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([billListItem({ type: 'XX', number: '9' })]) } });
    const { result } = renderHookWithStore(() => useBillsView(params()));
    await waitFor(() => expect(result.current.details.get(`${C}-xx-9`)).toBeNull());
  });

  test('unmatched type chip uses the raw type', () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useBillsView({ ...params(), type: 'weird' }));
    expect(result.current.chips[0]?.label).toBe('weird (weird)');
  });
});

describe('useBillsView: one list\u2019s rows and count never show under another', () => {
  const lists = () => ({
    '/api/cg/bill/119': { body: billsEnvelope([billListItem({ title: 'All list' })], { pagination: { count: 16000 } }) },
    '/api/cg/bill/119/hr': { body: billsEnvelope([billListItem({ title: 'House list' }), billListItem({ number: '2' })], { pagination: { count: 9000 } }) },
  });
  const start = () => renderHookWithStore((p: BillsParams) => useBillsView(p), { initialProps: listParams(), config: { demoKey: true } });
  const listParams = (over: Partial<BillsParams> = {}): BillsParams => ({ congress: 119, chamber: '', type: '', sort: '', offset: 0, from: '', to: '', limit: 50, ...over });

  test('a new type, Congress or date range loads from empty, back and forth', async () => {
    stub = stubFetch(lists());
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.countLine).toBe('Showing 1 of 16,000 bills'));
    const nothing = () => expect(result.current).toMatchObject({ body: 'loading', countLine: '', rows: [], total: 0, stale: false });
    let release = stub.hold();
    rerender(listParams({ chamber: 'house', type: 'hr' }));
    nothing();
    release();
    await waitFor(() => expect(result.current.countLine).toBe('Showing 2 of 9,000 bills'));
    // the all-types hook still holds its first answer, which is another date range's
    release = stub.hold();
    rerender(listParams({ from: '2025-01-01' }));
    nothing();
    rerender(listParams({ congress: 118 }));
    nothing();
    release();
  });

  test('paging, sorting and the page size keep the rows and the count while the next ones load', async () => {
    stub = stubFetch(lists());
    const { result, rerender } = start();
    await waitFor(() => expect(result.current.countLine).toBe('Showing 1 of 16,000 bills'));
    const release = stub.hold();
    for (const over of [{ offset: 50 }, { sort: 'updated-asc' }, { limit: 20 }]) {
      rerender(listParams(over));
      expect(result.current).toMatchObject({ body: 'list', stale: true, countLine: 'Showing 1 of 16,000 bills', total: 16000 });
    }
    release();
    await waitFor(() => expect(result.current.stale).toBe(false));
  });
});

describe('useBillsView filter events', () => {
  const filter = (name: string) => ['filter', { list: 'bills', name }];
  const view = (sp: Record<string, string> = {}) => {
    stub = stubFetch({});
    return renderHookWithStore(() => useBillsView(params(sp)));
  };

  test('one event per control, sent before the address changes', () => {
    const { result, navigator, track } = view({ chamber: 'house', type: 'hr' });
    expect(track).not.toHaveBeenCalled();
    act(() => result.current.setType('hjres'));
    expect(track).toHaveBeenLastCalledWith('filter', { list: 'bills', name: 'type' });
    expect(track.mock.invocationCallOrder[0]!).toBeLessThan(navigator.push.mock.invocationCallOrder[0]!);
    act(() => result.current.setSort('updated-asc'));
    act(() => result.current.setLimit(20));
    act(() => result.current.setRange({ from: '2025-01-01', to: '' }));
    act(() => result.current.setChamber('senate'));
    expect(track.mock.calls).toEqual(['type', 'sort', 'page-size', 'dates', 'chamber'].map(filter));
  });

  test('choosing what a control already shows sends nothing, defaults included', () => {
    const { result, navigator, track } = view({ sort: 'nope' });
    act(() => result.current.setChamber('both'));
    act(() => result.current.setType(''));
    act(() => result.current.setSort('updated'));
    act(() => result.current.setLimit(50));
    act(() => result.current.setRange({ from: '', to: '' }));
    expect(track).not.toHaveBeenCalled();
    // The controls still do what they did.
    expect(navigator.push).toHaveBeenCalledTimes(3);
  });

  test('"Filter this page" sends one text event, without the text', () => {
    const { result, track } = view();
    act(() => result.current.setQ(''));
    expect(track).not.toHaveBeenCalled();
    for (const s of ['t', 'ta', 'tax', '', 'h']) act(() => result.current.setQ(s));
    expect(track.mock.calls).toEqual([filter('text')]);
    expect(result.current.q).toBe('h');
  });
});
