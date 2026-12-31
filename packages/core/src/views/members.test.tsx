import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress, ordinal } from '../format';
import { parseMembersParams } from '../routeParams';
import { useMembersView } from './members';

let stub: FetchStub;
afterEach(() => stub?.restore());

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
    expect(result.current.eyebrow).toBe(`${ordinal(C)} Congress`);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.status).toBe('current');
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['W000779']);
    expect(result.current.page).toHaveLength(1);
    expect(result.current.chamberOf(all[0]!)).toBe('Senate');
    expect(result.current.chamberOf(all[2]!)).toBe('House');
    expect(result.current.chips).toEqual([]);
    expect(result.current.fingerprint).toMatchObject({ label: 'Legislative fingerprint', href: `/fingerprint/${C}` });
    expect(result.current.truncated).toBeNull();
    expect(result.current.clearHref).toBe('/members');
    expect(result.current.blurb).toContain('Everyone');
    expect(stub.callsTo(`/api/cg/member/congress/${C}`)[0]?.query.get('currentMember')).toBe('false');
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

  test('a state delegation, truncated, sorted chamber then district', async () => {
    const house2 = memberListItemHouse({ bioguideId: 'B1', name: 'Alpha', district: 1 });
    const house3 = memberListItemHouse({ bioguideId: 'B2', name: 'Beta', district: 1 });
    const nodistrict = memberListItemHouse({ bioguideId: 'B0', name: 'Zed', district: undefined, terms: { item: [{ chamber: 'House of Representatives' }] } });
    const nodistrict2 = memberListItemHouse({ bioguideId: 'B8', name: 'Yan', district: undefined });
    stub = stubFetch({
      '/api/cg/member/OR': { body: membersEnvelope([house3, house2, memberListItem(), nodistrict, nodistrict2], { pagination: { count: 300 } }) },
    });
    const { result } = renderHookWithStore(() => useMembersView(params({ state: 'OR', current: 'all' })));
    expect(result.current.eyebrow).toBe('Oregon delegation');
    expect(result.current.blurb).toContain('this state');
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.list.map((m) => m.bioguideId)).toEqual(['W000779', 'B8', 'B0', 'B1', 'B2']);
    expect(result.current.truncated).toEqual({ shown: 5, total: 300 });
    expect(result.current.chamberOf(nodistrict)).toBe('House');
    expect(result.current.chips[0]?.label).toBe('Oregon');
    expect(result.current.fingerprint?.label).toBe('Oregon’s fingerprint');
    expect(stub.callsTo('/api/cg/member/OR')[0]?.query.get('currentMember')).toBe('false');
    const sameDistrict = renderHookWithStore(() => useMembersView(params({ state: 'OR' })));
    await waitFor(() => expect(sameDistrict.result.current.loading).toBe(false));
    expect(stub.callsTo('/api/cg/member/OR')[1]?.query.get('currentMember')).toBe('true');
  });

  test('errors, for both lists', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { status: 500, body: { error: 'x' } }, '/api/cg/member/OR': { status: 500, body: { error: 'x' } } });
    const c = renderHookWithStore(() => useMembersView(params()));
    await waitFor(() => expect(c.result.current.error).toBeTruthy());
    const s = renderHookWithStore(() => useMembersView(params({ state: 'OR' })));
    await waitFor(() => expect(s.result.current.error).toBeTruthy());
  });

  test('a Congress before the fingerprints has no fingerprint link', () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useMembersView({ ...params(), congress: 50 }));
    expect(result.current.fingerprint).toBeNull();
  });

  test('refresh: the Congress list forces a no-cache refetch; a state list refetches', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) }, '/api/cg/member/OR': { body: membersEnvelope(all) } });
    const c = renderHookWithStore(() => useMembersView(params()));
    await waitFor(() => expect(c.result.current.loading).toBe(false));
    act(() => c.result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`/api/cg/member/congress/${C}`).some((x) => x.headers['cache-control'] === 'no-cache')).toBe(true));
    await waitFor(() => expect(c.result.current.refreshing).toBe(false));
    const s = renderHookWithStore(() => useMembersView(params({ state: 'OR' })));
    await waitFor(() => expect(s.result.current.loading).toBe(false));
    act(() => s.result.current.refresh());
    await waitFor(() => expect(stub.callsTo('/api/cg/member/OR').length).toBeGreaterThan(1));
    await waitFor(() => expect(s.result.current.refreshing).toBe(false));
    expect(stub.callsTo('/api/cg/member/OR').length).toBeGreaterThan(1);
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
});
