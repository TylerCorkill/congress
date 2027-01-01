import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub, type StubReply } from '@congress/test-utils/fetchStub';
import { renderHookWithStore, renderWithStore } from '@congress/test-utils/render';
import { billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import type { SearchKind, SearchResult } from '../analytics';
import { parseQuery, type Reading } from '../search';
import { makeStore } from '../store';
import { recentCongresses, SEARCH_EXAMPLES, SEARCH_RECENT, useBillLookup, useFoundEvent, useMemberMatches, useSearch, useTitleMatches } from './search';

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
  // H.R. 766 of the 119th: its record carries S. 766's law number.
  test('a referred bill’s law number is not trusted: no law in the card', async () => {
    const latestAction = { actionDate: '2025-01-28', text: 'Referred to the House Committee on Energy and Commerce.' };
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail({ latestAction, laws: [{ number: '119-120', type: 'Public Law' }] })) } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.bill).toBeTruthy());
    expect(result.current.law).toBeUndefined();
    expect(result.current.meta).not.toContain('Became');
    expect(result.current.stage).toBe('Committee');
    expect(result.current.status?.text.replaceAll('\u00a0', ' ')).toBe('The House sent it to the Committee on Energy and Commerce.');
  });

  test('found: sponsor, law and stage', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    expect(result.current.stage).toBeNull();
    expect(result.current.meta).toBe('');
    await waitFor(() => expect(result.current.bill).toBeTruthy());
    expect(result.current.meta).toContain('Rep. Arrington');
    expect(result.current.meta).toContain('Became Public Law 119-21');
    expect(result.current.stage).toBeTruthy();
    expect(result.current.status).toEqual({ text: 'It became law.', plain: true });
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

  test('the row: number, title, Congress and sponsor, status, law and date', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    expect(result.current.row).toMatchObject({ number: 'H.R. 1', title: 'H.R. 1 in the 119th Congress', loading: true, failed: false, href: undefined, meta: undefined, date: undefined });
    release();
    await waitFor(() => expect(result.current.row.loading).toBe(false));
    expect(result.current.row).toMatchObject({
      title: 'One Big Beautiful Bill Act',
      href: '/bill/119/hr/1',
      meta: '119th Congress, Jodey C. Arrington (R-TX)',
      status: 'It became law.',
      plain: true,
      law: 'Public Law 119-21',
      date: 'Jul 4, 2025',
    });
  });

  test('a failed lookup says why and can be tried again', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 500, body: { error: 'boom' } } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.row.failed).toBe(true));
    expect(result.current.row).toMatchObject({ meta: 'boom', href: '/bill/119/hr/1' });
    const calls = stub.calls.length;
    await act(async () => void result.current.retry());
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(calls));
  });

  test('404 is missing', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { status: 404, body: { error: 'no' } } });
    const { result } = renderHookWithStore(() => useBillLookup(reading, 119));
    await waitFor(() => expect(result.current.missing).toBe(true));
    expect(result.current.row).toMatchObject({ title: 'No H.R. 1 in the 119th Congress', href: undefined, meta: undefined, failed: false });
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

  test('a row’s party in words and its seat; no ID still has a key', async () => {
    stub = stubFetch({
      '/api/cg/member/congress/119': {
        body: membersEnvelope([
          memberListItem({ name: 'Doe, A', partyName: 'Democratic', state: 'Ohio', district: 3, terms: { item: [{ chamber: 'House of Representatives', startYear: 2021 }] } }),
          memberListItem({ name: 'Doe, B', bioguideId: undefined, partyName: undefined, state: 'Ohio', district: undefined }),
        ]),
      },
    });
    const { result } = renderHookWithStore(() => useMemberMatches('doe', 119));
    await waitFor(() => expect(result.current.total).toBe(2));
    expect(result.current.rows[0]).toMatchObject({ partyWord: 'Democrat', place: 'Ohio, district 3' });
    expect(result.current.rows[1]).toMatchObject({ key: 'member-1', partyWord: undefined, place: 'Ohio' });
  });

  test('retry loads the list again', async () => {
    let asked = 0;
    stub = stubFetch({ '/api/cg/member/congress/119': () => (asked++ ? { body: membersEnvelope([memberListItem()]) } : { status: 500, body: { error: 'boom' } }) });
    const { result } = renderHookWithStore(() => useMemberMatches('wyden', 119));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.total).toBe(1));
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

// The page as the web's view builds it: useSearch, the bill titles and the member list, and
// under them a row per recent Congress for a bill with none. Rows' effects run first, as there.
function BillRow({ r, congress }: { r: Extract<Reading, { kind: 'bill' }>; congress: number }) {
  useBillLookup(r, congress);
  return null;
}

function Page({ q, congress = 119, demoKey = false, show }: { q: string; congress?: number; demoKey?: boolean; show?: 'titles' }) {
  const { readings, direct } = useSearch({ q, congress });
  const titles = useTitleMatches({ q, congress, show });
  const name = readings[0]?.kind === 'member' ? readings[0].name : '';
  const members = useMemberMatches(name, congress, !!name && !demoKey && !titles.full);
  useFoundEvent({ q, congress, readings, members, titles });
  if (direct || demoKey) return null;
  return readings.map((r) => r.kind === 'bill' && recentCongresses(congress).map((c) => <BillRow key={c} r={r} congress={c} />));
}

const found = { body: billEnvelope() };
const gone = { status: 404, body: { error: 'no' } };
const broken = { status: 500, body: { error: 'boom' } };
const billPath = (c: number) => `/api/cg/bill/${c}/hr/1`;
const bills = (replies: StubReply[]) => Object.fromEntries(replies.map((reply, i) => [billPath(119 - i), reply]));
const titles = (total: number): StubReply => ({
  body: { congress: 119, total, listed: 20000, closest: false, bills: total ? [{ type: 'hr', number: '7', title: 'Farm Act', introducedDate: '2025-03-01', latestAction: null }] : [] },
});
const TITLES = 're:^/api/search/bills/';
const memberList = { body: membersEnvelope([memberListItem({ name: 'Warren, Elizabeth' })]) };
const members = { '/api/cg/member/congress/119': memberList, [TITLES]: titles(0), 're:^/api/cg/bill/119/hr/7$': { body: billEnvelope() } };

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
    ['7', 'unknown', 'none'],
  ])('%s sends %s, %s at once', (q, kind, result) => {
    stub = stubFetch();
    const { track } = renderWithStore(<Page q={q} />, { rtl: { reactStrictMode: true } });
    expect(track.mock.calls).toEqual([event(kind, result)]);
    // a state's name is looked for in the titles too, which its event doesn't wait for
    if (kind !== 'state') expect(stub.calls).toHaveLength(0);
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
    stub = stubFetch({ ...members, '/api/cg/member/congress/119': broken });
    const { track } = renderWithStore(<Page q="Warren" />);
    await waitFor(() => expect(track.mock.calls).toEqual([event('member', 'error')]));
  });

  test.each<[string, string, SearchKind, StubReply, StubReply, SearchResult]>([
    ['a name only titles match', 'Farm', 'member', memberList, titles(1), 'listed'],
    ['a name whose titles fail', 'Farm', 'member', memberList, broken, 'error'],
    ['a name that matches, whose titles fail', 'Warren', 'member', memberList, broken, 'listed'],
    ['words that titles match', '12345 farms', 'unknown', memberList, titles(1), 'listed'],
    ['words nothing matches', '12345 farms', 'unknown', memberList, titles(0), 'none'],
    ['words whose titles fail', '12345 farms', 'unknown', memberList, broken, 'error'],
  ])('%s', async (_, q, kind, list, titleReply, result) => {
    stub = stubFetch({ ...members, '/api/cg/member/congress/119': list, [TITLES]: titleReply });
    const { track } = renderWithStore(<Page q={q} />, { rtl: { reactStrictMode: true } });
    await waitFor(() => expect(track).toHaveBeenCalled());
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(track.mock.calls).toEqual([event(kind, result)]);
  });

  test('a match is sent without waiting for the other lookup; no match waits for both', async () => {
    stub = stubFetch(members);
    const release = stub.hold(/search\/bills/);
    const match = renderWithStore(<Page q="Warren" />);
    await waitFor(() => expect(match.track.mock.calls).toEqual([event('member', 'listed')]));
    const none = renderWithStore(<Page q="Nobody" />);
    await waitFor(() => expect(Object.values(none.store.getState().congressApi.queries).length + stub.calls.length).toBeGreaterThan(2));
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(none.track).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(none.track.mock.calls).toEqual([event('member', 'none')]));
  });

  test('the full list of titles is the same search: it sends nothing', async () => {
    stub = stubFetch({ ...members, [TITLES]: titles(1) });
    const { track } = renderWithStore(<Page q="Farm" show="titles" />);
    await waitFor(() => expect(stub.calls.some((c) => c.path.includes('/hr/7'))).toBe(true));
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(track).not.toHaveBeenCalled();
  });

  test('demo key: a bill is listed at once and a name sends nothing', () => {
    stub = stubFetch();
    const demo = { config: { demoKey: true } };
    expect(renderWithStore(<Page q="HR 1" demoKey />, demo).track.mock.calls).toEqual([event('bill', 'listed')]);
    expect(renderWithStore(<Page q="Warren" demoKey />, demo).track).not.toHaveBeenCalled();
    expect(renderWithStore(<Page q="12345 farms" demoKey />, demo).track).not.toHaveBeenCalled();
    expect(stub.calls).toHaveLength(0);
  });

  test('the typed text is in no event', async () => {
    stub = stubFetch({ ...members, ...bills([found, found, found, found]) });
    const typed = [
      '117 hr 3684', 'HR 1', 'S.Amdt. 2137', 'PN1272-5', 'Treaty Doc. 117-1', 'Roll 369', 'Oregon', 'Warren',
      'https://www.congress.gov/member/elizabeth-warren/W000817', 'https://www.congress.gov/help', '12345 farms',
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
