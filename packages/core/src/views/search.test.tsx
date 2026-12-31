import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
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
