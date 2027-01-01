import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { STATE_GRID } from '../fingerprint';
import { currentCongress } from '../format';
import { parseMembersParams } from '../routeParams';
import { matchesMember, SEARCH_PAUSE_MS, useMembersView } from './members';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const C = currentCongress();
const params = (sp: Record<string, string> = {}) => parseMembersParams(sp);
const all = [memberListItem(), memberListItemHouse(), memberListItemSparse()];

describe('useMembersView', () => {
  test('the Congress list: loads, sorts by name, defaults to current members', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useMembersView(params()));
    expect(result.current.loading).toBe(true);
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.status).toBe('current');
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['W000779']);
    expect(result.current.page).toHaveLength(1);
    expect(result.current.chamberOf(all[0]!)).toBe('Senate');
    expect(result.current.chamberOf(all[2]!)).toBe('House');
    expect(result.current.chips).toEqual([]);
    expect(result.current.fingerprint).toMatchObject({ label: 'Legislative fingerprint', href: `/fingerprint/${C}` });
    expect(result.current.clearHref).toBe('/members');
    expect(stub.callsTo(`/api/cg/member/congress/${C}`)[0]?.query.get('currentMember')).toBe('false');
  });

  test('a refresh keeps the list on screen', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    const { result } = renderHookWithStore(() => useMembersView(params()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const release = stub.hold();
    act(() => result.current.refresh());
    expect(result.current.refreshing).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.list).toHaveLength(1);
    release();
    await waitFor(() => expect(result.current.refreshing).toBe(false));
  });

  test('a dropped search is sent again when asked', () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    jest.useFakeTimers();
    const { result, navigator } = renderHookWithStore(() => useMembersView(params()));
    act(() => result.current.setSearch('wyden'));
    act(() => void jest.advanceTimersByTime(SEARCH_PAUSE_MS));
    // the address is unchanged: the replace was dropped
    act(() => result.current.resendSearch());
    act(() => void jest.advanceTimersByTime(SEARCH_PAUSE_MS));
    expect(navigator.replace).toHaveBeenCalledTimes(2);
    expect(navigator.replace).toHaveBeenLastCalledWith('/members?q=wyden', { scroll: false });
  });

  test('an older Congress defaults to all, filters by chamber and party', async () => {
    stub = stubFetch({
      '/api/cg/member/congress/118': (c) => (c.query.get('offset') === '0' ? { body: membersEnvelope(all, { pagination: { count: 3, next: 'x' } }) } : { body: membersEnvelope([]) }),
    });
    const { result } = renderHookWithStore(() => useMembersView(params({ congress: '118', chamber: 'house', party: 'R' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.status).toBe('all');
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['A000375']);
    expect(result.current.chips.map((c) => c.label)).toEqual(['House', 'Republicans']);
    expect(result.current.clearHref).toBe('/members?congress=118');
    expect(result.current.fingerprint?.href).toBe('/fingerprint/118?party=R&chamber=house');
    expect(result.current.fingerprint?.label).toBe('Republicans’ fingerprint');
  });

  test('"former" status, and Senate chip', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    const { result } = renderHookWithStore(() => useMembersView(params({ current: 'false', chamber: 'senate' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.list).toEqual([]);
    expect(result.current.chips.map((c) => c.label)).toEqual(['Senate', 'Former members']);
    const cur = renderHookWithStore(() => useMembersView(params({ current: 'all' })));
    await waitFor(() => expect(cur.result.current.loading).toBe(false));
    expect(cur.result.current.chips[0]?.label).toBe('Current and former');
    expect(cur.result.current.list).toHaveLength(3);
    const c2 = renderHookWithStore(() => useMembersView(params({ current: 'true' })));
    expect(c2.result.current.chips[0]?.label).toBe('Current members');
  });

  test('a state filters the one Congress list, sorted chamber then district', async () => {
    const or = (over: Parameters<typeof memberListItemHouse>[0]) => memberListItemHouse({ state: 'Oregon', ...over });
    const house2 = or({ bioguideId: 'B1', name: 'Alpha', district: 1 });
    const house3 = or({ bioguideId: 'B2', name: 'Beta', district: 1 });
    const nodistrict = or({ bioguideId: 'B0', name: 'Zed', district: undefined, terms: { item: [{ chamber: 'House of Representatives' }] } });
    const nodistrict2 = or({ bioguideId: 'B8', name: 'Yan', district: undefined });
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope([house3, house2, memberListItem(), memberListItemHouse(), nodistrict, nodistrict2]) } });
    const { result } = renderHookWithStore(() => useMembersView(params({ state: 'OR', current: 'all' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['W000779', 'B8', 'B0', 'B1', 'B2']);
    expect(result.current.chamberOf(nodistrict)).toBe('House');
    expect(result.current.chips[0]?.label).toBe('Oregon');
    expect(result.current.fingerprint?.label).toBe('Oregon’s fingerprint');
    expect(stub.calls).toHaveLength(1);
  });

  test('the current Congress opens on current members and a past one on everyone, with or without a state', () => {
    stub = stubFetch({});
    const status = (sp: Record<string, string>) => renderHookWithStore(() => useMembersView(params(sp))).result.current.status;
    expect(status({ state: 'OR' })).toBe('current');
    expect(status({ state: 'OR', congress: '118' })).toBe('all');
    expect(status({ congress: '118' })).toBe('all');
  });

  // Everyone differs in state, chamber, party or whether they still serve.
  const house = { item: [{ chamber: 'House of Representatives', startYear: 2025 }] };
  const gone = { item: [{ chamber: 'Senate', startYear: 2025, endYear: 2026 }] };
  const mixed = [
    memberListItem(),
    memberListItem({ bioguideId: 'M2', name: 'Merkley, Jeff' }),
    memberListItem({ bioguideId: 'M3', name: 'Sanders, Bernard', partyName: 'Independent', state: 'Vermont' }),
    memberListItem({ bioguideId: 'M4', name: 'Plaskett, Stacey E.', state: 'Virgin Islands', terms: house }),
    memberListItem({ bioguideId: 'M5', name: 'Hernández, Pablo José', state: 'Puerto Rico', terms: house }),
    memberListItem({ bioguideId: 'M6', name: 'Gone, Gary', partyName: 'Republican', terms: gone }),
    memberListItem({ bioguideId: 'M7', name: 'Lost, Lou', partyName: 'Republican', state: undefined, terms: house }),
  ];

  const combos = ['', 'house', 'senate'].flatMap((chamber) =>
    ['', 'D', 'R', 'I'].flatMap((party) => ['', 'true', 'false', 'all'].map((current) => ({ chamber, party, current }))),
  );

  test('every filter combination: the party counts add up and each tile counts what choosing it lists', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(mixed) } });
    const { result, rerender } = renderHookWithStore((sp: Record<string, string>) => useMembersView(params(sp)), { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    for (const combo of combos) {
      rerender(combo);
      const { tiles, parties, partyCounts, list } = result.current;
      expect(parties.reduce((n, p) => n + p.count, 0)).toBe(list.length);
      expect(parties.map((p) => p.count)).toEqual([...parties.map((p) => p.count)].sort((a, b) => b - a));
      expect(partyCounts.D + partyCounts.I + partyCounts.R).toBe(list.length);
      expect(tiles).toHaveLength(Object.keys(STATE_GRID).length);
      for (const tile of tiles.filter((t) => ['OR', 'VT', 'VI', 'PR', 'TX'].includes(t.code))) {
        rerender(Object.fromEntries(new URL(tile.href!, 'http://x').searchParams));
        expect(result.current.list).toHaveLength(tile.value!);
      }
    }
    expect(stub.calls).toHaveLength(1);
  });

  test('tiles: counts, spoken labels, the state field’s address, the chosen state marked', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(mixed) } });
    const release = stub.hold();
    const { result, navigator } = renderHookWithStore(() => useMembersView(params({ state: 'VT', party: 'D', q: 'ron', offset: '50' })));
    const tile = (code: string) => result.current.tiles.find((t) => t.code === code)!;
    // Before the list is in there is nothing to count.
    expect(tile('OR')).toMatchObject({ value: null, text: undefined, label: 'Oregon' });
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    // The chosen state and the name search don't change the counts.
    expect(tile('OR')).toMatchObject({ value: 2, text: '2', label: 'Oregon: 2 members', col: 2, row: 4, current: false });
    expect(tile('VI')).toMatchObject({ value: 1, label: 'U.S. Virgin Islands: 1 member' });
    expect(tile('GU')).toMatchObject({ value: 0, text: '0', label: 'Guam: no members' });
    expect(tile('VT')).toMatchObject({ value: 0, current: true });
    expect(tile('GU').href).toBe('/members?state=GU&party=D&q=ron');
    act(() => result.current.setState('GU'));
    expect(navigator.push).toHaveBeenLastCalledWith(tile('GU').href as string, { scroll: false });
  });

  test('the parties, largest first; a tie keeps the bar’s order', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(mixed) } });
    const { result } = renderHookWithStore(() => useMembersView(params({ chamber: 'house' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.parties).toEqual([
      { party: 'D', count: 2 },
      { party: 'R', count: 1 },
      { party: 'I', count: 0 },
    ]);
  });

  test('the name search narrows the list, has a chip and stays on the other addresses', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(mixed) } });
    const { result } = renderHookWithStore(() => useMembersView(params({ q: ' pablo HERNANDEZ ' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['M5']);
    expect(result.current.search).toBe('pablo HERNANDEZ');
    expect(result.current.chips).toEqual([{ label: '“pablo HERNANDEZ”', href: '/members' }]);
    expect(result.current.pageHref(50)).toBe('/members?q=pablo+HERNANDEZ&offset=50');
    expect(result.current.clearHref).toBe('/members');
  });

  test('typing replaces the address after a pause, on the first page', () => {
    jest.useFakeTimers();
    stub = stubFetch({});
    const { result, navigator, rerender } = renderHookWithStore((sp: Record<string, string>) => useMembersView(params(sp)), {
      initialProps: { state: 'OR', offset: '50' },
    });
    act(() => result.current.setSearch('ro'));
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS - 1));
    act(() => result.current.setSearch('ron '));
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS - 1));
    expect(navigator.replace).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(navigator.replace).toHaveBeenCalledTimes(1);
    expect(navigator.replace).toHaveBeenLastCalledWith('/members?state=OR&q=ron', { scroll: false });
    // The address catching up leaves the field as typed, trailing space and all.
    rerender({ state: 'OR', q: 'ron' } as never);
    expect(result.current.search).toBe('ron ');
    // A search from elsewhere (Back, "Clear", a chip) refills it, without navigating again.
    rerender({ state: 'OR' } as never);
    expect(result.current.search).toBe('');
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS));
    expect(navigator.replace).toHaveBeenCalledTimes(1);
    // Emptying the field drops q; a past Congress and the other filters stay.
    rerender({ congress: '118', q: 'ron', current: 'false', party: 'D', chamber: 'house' } as never);
    act(() => result.current.setSearch(''));
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS));
    expect(navigator.replace).toHaveBeenLastCalledWith('/members?chamber=house&party=D&current=false&congress=118', { scroll: false });
  });

  test('a failed load gives one error, and no counts', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useMembersView(params({ state: 'OR' })));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.loading).toBe(false);
    expect(result.current.list).toEqual([]);
    expect(result.current.tiles.every((t) => t.value === null)).toBe(true);
  });

  test('a Congress before the fingerprints has no fingerprint link', () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useMembersView({ ...params(), congress: 50 }));
    expect(result.current.fingerprint).toBeNull();
  });

  test('refresh forces a no-cache refetch of the Congress list, with a state too', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    const { result } = renderHookWithStore(() => useMembersView(params({ state: 'OR' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.calls.some((x) => x.headers['cache-control'] === 'no-cache')).toBe(true));
    await waitFor(() => expect(result.current.refreshing).toBe(false));
  });

  test('navigator actions and the Bioguide field', () => {
    stub = stubFetch({});
    const { result, navigator } = renderHookWithStore(() => useMembersView(params({ state: 'OR', party: 'D', chamber: 'senate', offset: '50' })));
    const opts = { scroll: false };
    act(() => result.current.setState('WA'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?state=WA&chamber=senate&party=D', opts);
    act(() => result.current.setChamber('all'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?state=OR&party=D', opts);
    act(() => result.current.setChamber('house'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('chamber=house'), opts);
    act(() => result.current.setParty('all'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?state=OR&chamber=senate', opts);
    act(() => result.current.setParty('R'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('party=R'), opts);
    act(() => result.current.setStatus('former'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('current=false'), opts);
    act(() => result.current.setStatus('current'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('current=true'), opts);
    act(() => result.current.setStatus('all'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('current=all'), opts);
    expect(result.current.pageHref(0)).not.toContain('offset');
    expect(result.current.pageHref(50)).toContain('offset=50');
    // Bioguide
    act(() => result.current.goToBioguide());
    expect(navigator.push).toHaveBeenCalledTimes(8);
    act(() => result.current.setBio(' w000779 '));
    act(() => result.current.goToBioguide());
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779');
  });
});

describe('matchesMember', () => {
  const m = memberListItem({ name: 'Hernández, Pablo José', state: 'Puerto Rico' });
  test.each([
    ['Pablo Hernandez', true],
    ['HERNÁNDEZ, pablo', true],
    ['hern', true],
    ['puerto rico', true],
    ['hernandez rico', true],
    ['PR', false],
    ['pablo smith', false],
    ['', true],
  ])('%j', (query, out) => {
    expect(matchesMember(m, query)).toBe(out);
  });
  test('a member with no name or state', () => {
    expect(matchesMember(memberListItem({ name: undefined, state: undefined }), 'x')).toBe(false);
  });
});

describe('useMembersView filter events', () => {
  const filter = (name: string) => ['filter', { list: 'members', name }];
  const view = (sp: Record<string, string> = {}) => {
    stub = stubFetch({});
    return renderHookWithStore(() => useMembersView(params(sp)));
  };

  test('one event per control, without the value, sent before the address changes', () => {
    const { result, navigator, track } = view();
    expect(track).not.toHaveBeenCalled();
    act(() => result.current.setState('WA'));
    expect(track).toHaveBeenLastCalledWith('filter', { list: 'members', name: 'state' });
    expect(track.mock.invocationCallOrder[0]!).toBeLessThan(navigator.push.mock.invocationCallOrder[0]!);
    act(() => result.current.setChamber('house'));
    act(() => result.current.setParty('R'));
    act(() => result.current.setStatus('former'));
    expect(track.mock.calls).toEqual(['state', 'chamber', 'party', 'status'].map(filter));
  });

  test('choosing what a control already shows sends nothing, defaults included', () => {
    const { result, navigator, track } = view();
    act(() => result.current.setState(''));
    act(() => result.current.setChamber('all'));
    act(() => result.current.setParty('all'));
    act(() => result.current.setStatus('current'));
    expect(track).not.toHaveBeenCalled();
    expect(navigator.push).toHaveBeenCalledTimes(4);
  });

  test('the name box sends one text event, without the text', () => {
    const { result, track } = view();
    act(() => result.current.setSearch(''));
    expect(track).not.toHaveBeenCalled();
    for (const s of ['s', 'sm', '', 'j']) act(() => result.current.setSearch(s));
    expect(track.mock.calls).toEqual([filter('text')]);
  });
});
