import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import type { Track } from '../analytics';
import { makeStore } from '../store';
import { holdDate } from '@congress/test-utils/clock';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { useTitleMatches, type TitleMatchesView } from './search';

let stub: FetchStub;
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const bill = (n: number, action: string | null = 'Referred to the House Committee on Agriculture.') => ({
  type: 'hr',
  number: String(n),
  title: `Farm Act ${n}`,
  introducedDate: '2025-03-01',
  latestAction: action === null ? null : { text: action, actionDate: '2026-07-23' },
});
const pageOf = (bills: ReturnType<typeof bill>[], total = bills.length, more: object = {}) => ({ congress: 119, total, listed: 20000, closest: total > 0, bills, ...more });
const sponsored = billEnvelope({ ...billDetail, sponsors: [{ firstName: 'Glenn', lastName: 'Thompson', party: 'R', state: 'PA', district: 15 }] });

const SEARCH = 're:^/api/search/bills/';
const SEARCH_PATH = '/api/search/bills/';
const DETAIL = 're:^/api/cg/bill/';
const DETAIL_PATH = '/api/cg/bill/';
const asked = () => stub.calls.filter((c) => c.path.startsWith(SEARCH_PATH)).map((c) => c.url.slice(c.url.indexOf(SEARCH_PATH)));

type Props = Parameters<typeof useTitleMatches>[0];
const render = (props: Partial<Props> = {}, demoKey = false) =>
  renderHookWithStore((p: Props) => useTitleMatches(p), { initialProps: { q: 'farm', congress: 119, ...props }, config: { demoKey } });
type Of<S> = Extract<TitleMatchesView, { state: S }>;
const reach = async <S extends TitleMatchesView['state']>(result: { current: TitleMatchesView }, state: S) => {
  await waitFor(() => expect(result.current.state).toBe(state), { timeout: 5000 });
  return result.current as Of<S>;
};

describe('useTitleMatches', () => {
  test('the count, both sentences, 12 rows with their sponsors and the link to all', async () => {
    stub = stubFetch({
      [SEARCH]: { body: pageOf(Array.from({ length: 12 }, (_, i) => bill(i + 1)), 185) },
      [DETAIL]: { body: sponsored },
    });
    const release = stub.hold(/^\/api\/cg\/bill\//);
    const { result } = render({ q: '  farm  ' });
    expect(result.current).toMatchObject({ state: 'searching', words: 'Searching bill titles…', head: undefined });
    const view = await reach(result, 'ready');
    expect(view).toMatchObject({
      full: false,
      total: 185,
      head: { heading: '185 bills match', note: 'From the 119th Congress, newest first after the closest match.', pager: undefined },
      all: { label: 'All 185 bills', href: '/search?q=farm&show=titles' },
    });
    expect(view.rows).toHaveLength(12);
    expect(view.rows[0]).toMatchObject({ number: 'H.R. 1', title: 'Farm Act 1', href: '/bill/119/hr/1', loading: true, meta: undefined, date: expect.any(String) });
    expect(view.rows[0].status?.text).toBeTruthy();
    expect(asked()).toEqual([`${SEARCH_PATH}119?q=farm&offset=0&limit=12`]);
    release();
    await waitFor(() => expect((result.current as Of<'ready'>).rows[11].meta).toBe('Glenn Thompson (R-PA)'));
  });

  test('several words and punctuation are sent as typed; one match', async () => {
    stub = stubFetch({ [SEARCH]: { body: pageOf([bill(1, null)], 1) }, [DETAIL]: { status: 500, body: {} } });
    const { result } = render({ q: 'farmers’ “clean air” act, 2026' });
    await waitFor(() => expect((result.current as Of<'ready'>).rows?.[0].loading).toBe(false));
    const view = result.current as Of<'ready'>;
    expect(new URL(asked()[0], 'http://x').searchParams.get('q')).toBe('farmers’ “clean air” act, 2026');
    expect(view.head).toMatchObject({ heading: '1 bill matches', note: 'From the 119th Congress.' });
    // the failed lookup leaves the row without a sponsor
    expect(view.rows[0]).toMatchObject({ meta: undefined, date: undefined });
    expect(view.all).toBeUndefined();
  });

  test('without a closest match, and with no sponsor; an odd type is not looked up', async () => {
    stub = stubFetch({
      [SEARCH]: { body: pageOf([bill(1), { ...bill(2), type: 'x' }], 2, { closest: false }) },
      [DETAIL]: { body: billEnvelope({ ...billDetail, sponsors: [] }) },
    });
    const { result } = render();
    await waitFor(() => expect((result.current as Of<'ready'>).rows?.every((r) => !r.loading)).toBe(true));
    const view = result.current as Of<'ready'>;
    expect(view.head?.note).toBe('From the 119th Congress, newest first.');
    expect(view.rows.map((r) => r.meta)).toEqual([undefined, undefined]);
    expect(stub.calls.filter((c) => c.path.startsWith(DETAIL_PATH))).toHaveLength(1);
  });

  test.each([
    ['119 hr 1', 119],
    ['HR 1', 119],
    ['PN1272', 119],
    ['roll 12', 119],
    ['https://www.congress.gov/bill/117th-congress/house-bill/3684', 119],
    ['ab', 119],
    ['OR', 119],
    ['', 119],
    ['farm', 92],
  ])('%s in the %s is off and sends nothing, even as &show=titles', async (q, congress) => {
    stub = stubFetch();
    const { result } = render({ q, congress, show: 'titles' });
    expect(result.current).toEqual({ state: 'off', full: false });
    expect(stub.calls).toHaveLength(0);
  });

  test('a state name and words the app has no reading for are searched', async () => {
    stub = stubFetch({ [SEARCH]: { body: pageOf([]) } });
    for (const q of ['Oregon', 'clean air act 2026']) await reach(render({ q }).result, 'ready');
    expect(asked()).toHaveLength(2);
  });

  test('the demo key asks nothing and says which searches need a key', () => {
    stub = stubFetch();
    expect(render({ q: 'Warren' }, true).result.current).toEqual({ state: 'needsKey', full: false, words: 'Searching members and bill titles needs a congress.gov API key.' });
    expect(render({ q: 'clean air act 2026', show: 'titles' }, true).result.current).toEqual({ state: 'needsKey', full: true, words: 'Searching bill titles needs a congress.gov API key.' });
    expect(stub.calls).toHaveLength(0);
  });

  test('preparing, with how far along, then ready; asks every 2 seconds', async () => {
    let done = 0;
    stub = stubFetch({
      [SEARCH]: () => {
        done += 1;
        if (done === 1) return { status: 202, body: { building: true, done: 0, total: 0 } };
        if (done === 2) return { status: 202, body: { building: true, done: 1250, total: 21054 } };
        return { body: pageOf([]) };
      },
    });
    jest.useFakeTimers({ now: Date.now() });
    const { result } = render();
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(result.current).toEqual({ state: 'preparing', full: false, words: 'Gathering bill titles for the 119th Congress. This can take up to a minute.', progress: undefined });
    await act(async () => jest.advanceTimersByTimeAsync(1999));
    expect(asked()).toHaveLength(1);
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect((result.current as Of<'preparing'>).progress).toBe('1,250 of 21,054');
    await act(async () => jest.advanceTimersByTimeAsync(2000));
    expect(result.current.state).toBe('ready');
  });

  test('leaving the page, or going inactive, stops the asking; a new query drops the old answer', async () => {
    stub = stubFetch({ [SEARCH]: { status: 202, body: { building: true, done: 1, total: 2 } } });
    jest.useFakeTimers({ now: Date.now() });
    const { result, rerender, unmount } = render();
    await act(async () => jest.advanceTimersByTimeAsync(2000));
    expect(asked()).toHaveLength(2);
    // another query: nothing of the first one's
    rerender({ q: 'water', congress: 119 });
    expect(result.current.state).toBe('searching');
    await act(async () => jest.advanceTimersByTimeAsync(4000));
    expect(asked().filter((u) => u.includes('q=farm'))).toHaveLength(2);
    rerender({ q: 'water', congress: 119, active: false });
    const before = asked().length;
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(asked()).toHaveLength(before);
    rerender({ q: 'water', congress: 119, active: true });
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(asked()).toHaveLength(before + 1);
    unmount();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(asked()).toHaveLength(before + 1);
  });

  test('a failure gives the server’s message, and can be tried again', async () => {
    let down = true;
    stub = stubFetch({ [SEARCH]: () => (down ? { status: 429, body: { error: 'Too many requests.' } } : { body: pageOf([]) }) });
    const { result } = render();
    const failed = await reach(result, 'failed');
    expect(failed).toMatchObject({ words: 'Bill titles could not be searched.', message: 'Too many requests.' });
    down = false;
    act(() => failed.retry());
    await reach(result, 'ready');
  });

  test('a failure without a message', async () => {
    stub = stubFetch({ [SEARCH]: { status: 502, body: {} } });
    expect((await reach(render().result, 'failed')).message).toBe('Request failed (502)');
  });

  test('no match: the Congress searched and the one before', async () => {
    stub = stubFetch({ [SEARCH]: { body: pageOf([]) } });
    const view = await reach(render().result, 'ready');
    expect(view.head).toBeUndefined();
    expect(view.none).toEqual({
      words: 'No bill titles in the 119th Congress match “farm”.',
      nothingWords: 'Nothing matches “farm” in the 119th Congress. Try fewer words, a bill number or a member’s name.',
      previous: { label: 'Search the 118th Congress', href: '/search?q=farm&congress=118' },
    });
    const first = await reach(render({ congress: 93, show: 'titles' }).result, 'ready');
    expect(first.none?.previous).toBeUndefined();
  });

  test('a Congress with nothing listed yet says so, not "no match"', async () => {
    jest.setSystemTime(Date.UTC(2027, 0, 3, 18));
    stub = stubFetch({ [SEARCH]: { body: pageOf([], 0, { listed: 0 }) } });
    const view = await reach(render({ congress: 120, show: 'titles' }).result, 'ready');
    const words = 'congress.gov lists no bills for the 120th Congress yet.';
    expect(view.none).toEqual({ words, nothingWords: words, previous: { label: 'See the 119th Congress', href: '/search?q=farm&congress=119&show=titles' } });
    // a past Congress with an empty list is only "no match"
    const past = await reach(render({ congress: 118 }).result, 'ready');
    expect(past.none?.words).toBe('No bill titles in the 118th Congress match “farm”.');
  });

  test('the full list: 50 at a time, and no rows of one page under another', async () => {
    stub = stubFetch({
      [SEARCH]: ({ query }) => {
        const o = Number(query.get('offset'));
        return { body: pageOf(o < 120 ? [bill(o + 1)] : [], 120) };
      },
      [DETAIL]: { body: sponsored },
    });
    const { result, rerender } = render({ show: 'titles' });
    const view = await reach(result, 'ready');
    expect(view).toMatchObject({ full: true, all: undefined });
    expect(view.head?.pager).toMatchObject({ offset: 0, size: 50, total: 120 });
    expect(view.head?.pager?.hrefFor(50)).toBe('/search?q=farm&show=titles&offset=50');
    rerender({ q: 'farm', congress: 119, show: 'titles', offset: 50 });
    expect(result.current).toMatchObject({ state: 'searching', head: { heading: '120 bills match', pager: { offset: 0 } } });
    expect('rows' in result.current).toBe(false);
    await waitFor(() => expect((result.current as Of<'ready'>).rows?.[0].number).toBe('H.R. 51'));
    // another Congress: not the other one's count
    rerender({ q: 'farm', congress: 118, show: 'titles', offset: 0 });
    expect(result.current).toMatchObject({ state: 'searching', head: undefined });
    await reach(result, 'ready');
    // past the end: the last page
    rerender({ q: 'farm', congress: 119, show: 'titles', offset: 999 });
    await waitFor(() => expect((result.current as Of<'ready'>).head?.pager?.offset).toBe(100));
    expect(asked().slice(-2)).toEqual([`${SEARCH_PATH}119?q=farm&offset=999&limit=50`, `${SEARCH_PATH}119?q=farm&offset=100&limit=50`]);
  });
});

describe('the load-error event of a title search', () => {
  const failures = () => {
    const track = jest.fn<Track>();
    return { track, store: makeStore({ config: { demoKey: false } }, track) };
  };

  test.each([
    ['a refusal keeps its status', { status: 503, body: { error: 'down' } }, 503],
    ['an unreadable reply keeps its status', { text: 'not json' }, 200],
  ])('%s', async (_, reply, status) => {
    stub = stubFetch({ [SEARCH]: reply });
    const { track, store } = failures();
    const { result } = renderHookWithStore(() => useTitleMatches({ q: 'farm', congress: 119 }), { store });
    await reach(result, 'failed');
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'bill-titles', status }]]);
  });

  test('leaving before the answer sends nothing', async () => {
    stub = stubFetch({ [SEARCH]: { status: 500, body: { error: 'x' } } });
    const release = stub.hold();
    const { track, store } = failures();
    const { unmount } = renderHookWithStore(() => useTitleMatches({ q: 'farm', congress: 119 }), { store });
    unmount();
    await act(async () => release());
    expect(track).not.toHaveBeenCalled();
  });
});
