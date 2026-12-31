import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub, type StubReply } from '@congress/test-utils/fetchStub';
import { renderHookWithStore, renderWithStore } from '@congress/test-utils/render';
import { billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import type { SearchKind, SearchResult } from '../analytics';
import { parseQuery, type Reading } from '../search';
import { makeStore } from '../store';
import { recentCongresses, SEARCH_EXAMPLES, SEARCH_RECENT, useBillLookup, useMemberMatches, useSearch } from './search';

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('useSearch', () => {
  test('one record with its Congress opens directly via replace', () => {
    stub = stubFetch();
    const { result, navigator } = renderHookWithStore(() => useSearch({ q: '117 hr 3684', congress: 119 }));
    expect(result.current.direct).toBe('/bill/117/hr/3684');
    expect(navigator.replace).toHaveBeenCalledWith('/bill/117/hr/3684');
    expect(result.current.listed).toBe(false);
    expect(result.current.value).toBe('117 hr 3684');
  });

  test('a bill without a Congress is listed, not opened', () => {
    stub = stubFetch();
    const { result, navigator } = renderHookWithStore(() => useSearch({ q: 'hr3684', congress: 119 }));
    expect(result.current.direct).toBeNull();
    expect(result.current.listed).toBe(true);
    expect(navigator.replace).not.toHaveBeenCalled();
    expect(result.current.readings.length).toBeGreaterThan(0);
  });

  test('a name reads as a member; an empty query has no readings', () => {
    stub = stubFetch();
    const name = renderHookWithStore(() => useSearch({ q: 'Warren', congress: 119 }));
    expect(name.result.current.listed).toBe(false);
    expect(name.result.current.readings.some((r) => r.kind === 'member')).toBe(true);
    const none = renderHookWithStore(() => useSearch({ q: '', congress: 119 }));
    expect(none.result.current.readings).toEqual([]);
    expect(none.result.current.listed).toBe(false);
  });

  test('submit pushes a search for the box text; blank does nothing; examples link', () => {
    stub = stubFetch();
    const { result, navigator } = renderHookWithStore(() => useSearch({ q: '', congress: 118 }));
    act(() => result.current.submit());
    expect(navigator.push).not.toHaveBeenCalled();
    act(() => result.current.setValue('  Oregon '));
    act(() => result.current.submit());
    expect(navigator.push).toHaveBeenCalledWith('/search?q=Oregon&congress=118');
    expect(result.current.exampleHref('hr 1')).toBe('/search?q=hr+1&congress=118');
  });

  test('constants', () => {
    expect(recentCongresses(3)).toEqual([3, 2, 1]);
    expect(recentCongresses(119)).toHaveLength(SEARCH_RECENT);
    expect(SEARCH_EXAMPLES.length).toBeGreaterThan(0);
  });
});

const reading = { kind: 'bill', type: 'hr', number: 1 } as const;

describe('useBillLookup', () => {
  test('found: sponsor, law and stage', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    expect(result.current.stage).toBeNull();
    expect(result.current.meta).toBe('');
    await waitFor(() => expect(result.current.bill).toBeTruthy());
    expect(result.current.meta).toContain('Rep. Arrington');
    expect(result.current.meta).toContain('Became Public Law 119-21');
    expect(result.current.stage).toBeTruthy();
    expect(result.current.missing).toBe(false);
  });

  test('no sponsor, latest action instead of a law', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail({ sponsors: undefined, laws: undefined, latestAction: { actionDate: '2025-02-01', text: 'Referred.' } })) } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.bill).toBeTruthy());
    expect(result.current.meta).toMatch(/^Referred\./);
  });

  test('a sparse bill has an empty meta', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetailSparse()) } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.bill).toBeTruthy());
    expect(result.current.meta).toBe('');
  });

  test('404 is missing', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 404, body: { error: 'no' } } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.missing).toBe(true));
  });
});

describe('useMemberMatches', () => {
  const route = {
    '/api/cg/member/congress/119': {
      body: membersEnvelope([
        memberListItem({ name: 'Warren, Elizabeth', partyName: 'Democratic', state: 'Massachusetts', terms: { item: [{ chamber: 'Senate', startYear: 2013 }] } }),
        memberListItemHouse({ name: 'Warrén, Jo', terms: { item: [{ chamber: 'House of Representatives', startYear: 2017 }] } }),
        memberListItemSparse({ name: undefined, bioguideId: 'N1' }),
        memberListItemSparse({ name: 'Other, Person', bioguideId: 'O1', state: 'Narnia', partyName: 'Independent' }),
      ]),
    },
  };

  test('matches accent-insensitively, formats rows', async () => {
    stub = stubFetch(route);
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useMemberMatches('warren, ', 119));
    expect(result.current.loading).toBe(true);
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.total).toBe(2);
    expect(result.current.rows[0]).toMatchObject({ key: 'W000779', href: '/member/W000779', chamber: 'Senate', sub: 'Democratic · Massachusetts', tag: 'D-MA' });
    expect(result.current.rows[1]).toMatchObject({ chamber: 'House', tag: expect.stringContaining('R-TX-19') });
  });

  test('rows without terms, party or a known state', async () => {
    stub = stubFetch(route);
    const { result } = renderHookWithStore(() => useMemberMatches('other', 119));
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(result.current.rows[0]).toMatchObject({ chamber: undefined, sub: 'Independent · Narnia', tag: 'I-Narnia' });
  });

  test('an empty name matches everyone (nameless members too); at most 30 rows; errors surface', async () => {
    const many = Array.from({ length: 35 }, (_, i) => memberListItem({ bioguideId: `M${i}`, name: `Member ${i}` }));
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope(many) }, '/api/cg/member/congress/118': { status: 500, body: { error: 'boom' } } });
    const { result } = renderHookWithStore(() => useMemberMatches('', 119));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.total).toBe(35);
    expect(result.current.rows).toHaveLength(30);
    const bad = renderHookWithStore(() => useMemberMatches('x', 118));
    await waitFor(() => expect(bad.result.current.error?.message).toBe('boom'));
  });
});

// The page as the views build it: useSearch above, and under it a row per recent Congress
// for a bill with none, or the member list for a name. Rows' effects run first, as there.
function BillRow({ r, congress }: { r: Extract<Reading, { kind: 'bill' }>; congress: number }) {
  useBillLookup(r, congress);
  return null;
}

function MemberRows({ name, congress }: { name: string; congress: number }) {
  useMemberMatches(name, congress);
  return null;
}

function Page({ q, congress = 119, demoKey = false }: { q: string; congress?: number; demoKey?: boolean }) {
  const { readings, direct } = useSearch({ q, congress });
  if (direct || demoKey) return null;
  return readings.map((r, i) => {
    if (r.kind === 'bill') return recentCongresses(congress).map((c) => <BillRow key={c} r={r} congress={c} />);
    return r.kind === 'member' ? <MemberRows key={i} name={r.name} congress={congress} /> : null;
  });
}

const found = { body: billEnvelope() };
const gone = { status: 404, body: { error: 'no' } };
const broken = { status: 500, body: { error: 'boom' } };
const billPath = (c: number) => `/api/cg/bill/${c}/hr/1`;
const bills = (replies: StubReply[]) => Object.fromEntries(replies.map((reply, i) => [billPath(119 - i), reply]));
const members = { '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem({ name: 'Warren, Elizabeth' })]) } };

const event = (kind: SearchKind, result: SearchResult) => ['search', { kind, result }];

describe('the search event', () => {
  test.each<[string, SearchKind, SearchResult]>([
    ['117 hr 3684', 'bill', 'opened'],
    ['117 samdt 2137', 'amendment', 'opened'],
    ['118 PN 1272', 'nomination', 'opened'],
    ['Treaty Doc. 117-1', 'treaty', 'opened'],
    ['117 house roll 12 session 1', 'vote', 'opened'],
    ['https://www.congress.gov/member/elizabeth-warren/W000817', 'link', 'opened'],
    ['S.Amdt. 2137', 'amendment', 'listed'],
    ['PN1272-5', 'nomination', 'listed'],
    ['Roll 369', 'vote', 'listed'],
    ['Oregon', 'state', 'listed'],
    ['https://www.congress.gov/help', 'external', 'none'],
    ['12345', 'unknown', 'none'],
  ])('%s sends %s, %s at once', (q, kind, result) => {
    stub = stubFetch();
    const { track } = renderWithStore(<Page q={q} />, { rtl: { reactStrictMode: true } });
    expect(track.mock.calls).toEqual([event(kind, result)]);
    expect(stub.calls).toHaveLength(0);
  });

  test('"Roll 369" reads as several votes (and sends one, above)', () => {
    expect(parseQuery('Roll 369', { congress: 119, current: 119, year: 2026 }).length).toBeGreaterThan(1);
  });

  test.each(['', '   '])('nothing typed (%j) sends nothing', (q) => {
    stub = stubFetch();
    const { track } = renderWithStore(<Page q={q} />);
    expect(track).not.toHaveBeenCalled();
  });

  test('an opened record is sent before the page changes', () => {
    stub = stubFetch();
    const { track, navigator } = renderWithStore(<Page q="117 hr 3684" />);
    expect(track.mock.invocationCallOrder[0]).toBeLessThan(navigator.replace.mock.invocationCallOrder[0]);
  });

  test('once per search: not again on a re-render, again for another Congress', () => {
    stub = stubFetch();
    const { track, rerender } = renderWithStore(<Page q="Oregon" />, { rtl: { reactStrictMode: true } });
    rerender(<Page q="Oregon" />);
    expect(track.mock.calls).toEqual([event('state', 'listed')]);
    rerender(<Page q="Oregon" congress={118} />);
    expect(track.mock.calls).toEqual([event('state', 'listed'), event('state', 'listed')]);
  });

  test.each<[string, StubReply[], SearchResult]>([
    ['all four have it', [found, found, found, found], 'listed'],
    ['one has it, others fail', [broken, gone, found, broken], 'listed'],
    ['all answer 404', [gone, gone, gone, gone], 'none'],
    ['none has it and one failed', [gone, gone, broken, gone], 'error'],
  ])('HR 1: %s', async (_, replies, result) => {
    stub = stubFetch(bills(replies));
    const { track } = renderWithStore(<Page q="HR 1" />, { rtl: { reactStrictMode: true } });
    await waitFor(() => expect(track).toHaveBeenCalled());
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(track.mock.calls).toEqual([event('bill', result)]);
    expect(stub.calls).toHaveLength(4);
  });

  test('HR 1: sent when the first is found, without waiting for the rest', async () => {
    stub = stubFetch(bills([gone, found, gone, gone]));
    const release = stub.hold(/bill\/(119|117|116)\//);
    const { track } = renderWithStore(<Page q="HR 1" />);
    await waitFor(() => expect(track.mock.calls).toEqual([event('bill', 'listed')]));
    release();
  });

  test('HR 1: none and error wait for all four; leaving first sends nothing', async () => {
    stub = stubFetch(bills([gone, gone, broken, gone]));
    const release = stub.hold(billPath(116));
    const { track, store, unmount } = renderWithStore(<Page q="HR 1" />);
    await waitFor(() => expect(Object.values(store.getState().congressApi.queries).filter((q) => q?.status === 'rejected')).toHaveLength(3));
    expect(track).not.toHaveBeenCalled();
    unmount();
    await act(async () => release());
    expect(track).not.toHaveBeenCalled();
  });

  test('HR 1 coming back after a failure does not send the old error', async () => {
    let reply: StubReply = broken;
    stub = stubFetch({ 're:^/api/cg/bill/': () => reply });
    const store = makeStore({ config: { demoKey: false } });
    const first = renderWithStore(<Page q="HR 1" />, { store });
    await waitFor(() => expect(first.track.mock.calls).toEqual([event('bill', 'error')]));
    first.unmount();
    reply = found;
    const back = renderWithStore(<Page q="HR 1" />, { store, rtl: { reactStrictMode: true } });
    await waitFor(() => expect(back.track).toHaveBeenCalled());
    expect(back.track.mock.calls).toEqual([event('bill', 'listed')]);
  });

  test.each<[string, string, SearchResult]>([
    ['a match', 'Warren', 'listed'],
    ['no match', 'Nobody', 'none'],
  ])('a name with %s sends when the list has loaded', async (_, q, result) => {
    stub = stubFetch(members);
    const release = stub.hold();
    const { track, rerender } = renderWithStore(<Page q={q} />, { rtl: { reactStrictMode: true } });
    expect(track).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(track).toHaveBeenCalled());
    rerender(<Page q={q} />);
    expect(track.mock.calls).toEqual([event('member', result)]);
  });

  test('a name whose member list fails sends error', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': broken });
    const { track } = renderWithStore(<Page q="Warren" />);
    await waitFor(() => expect(track.mock.calls).toEqual([event('member', 'error')]));
  });

  test('demo key: a bill is listed at once and a name sends nothing', () => {
    stub = stubFetch();
    const demo = { config: { demoKey: true } };
    expect(renderWithStore(<Page q="HR 1" demoKey />, demo).track.mock.calls).toEqual([event('bill', 'listed')]);
    expect(renderWithStore(<Page q="Warren" demoKey />, demo).track).not.toHaveBeenCalled();
    expect(stub.calls).toHaveLength(0);
  });

  test('the typed text is in no event', async () => {
    stub = stubFetch({ ...members, ...bills([found, found, found, found]) });
    const typed = [
      '117 hr 3684', 'HR 1', 'S.Amdt. 2137', 'PN1272-5', 'Treaty Doc. 117-1', 'Roll 369', 'Oregon', 'Warren',
      'https://www.congress.gov/member/elizabeth-warren/W000817', 'https://www.congress.gov/help', '12345',
    ];
    for (const q of typed) {
      const { track, unmount } = renderWithStore(<Page q={q} />);
      await waitFor(() => expect(track).toHaveBeenCalledTimes(1));
      const sent = JSON.stringify(track.mock.calls).toLowerCase();
      expect(sent).not.toContain(q.toLowerCase());
      unmount();
    }
  });
});
