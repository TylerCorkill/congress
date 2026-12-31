import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { renderHookWithStore, waitFor } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { useCollectionView } from './browse/collection';
import { currentCongress } from './format';
import { notYet } from './newCongress';
import { parseBillsParams, parseFingerprintRoute, parseMembersParams, parseSearchParams, parseVotesParams } from './routeParams';
import { useBillsView } from './views/bills';
import { useFingerprintView } from './views/fingerprint';
import { useMembersView } from './views/members';
import { useMemberMatches } from './views/search';
import { useVotesView } from './views/votes';

// The first weeks of the 120th Congress: nothing introduced, voted on or listed yet.

const FAKE_DATE_ONLY = [
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick',
  'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
] as const;

const none = { pagination: { count: 0 }, bills: [], laws: [], members: [], houseRollCallVotes: [], committees: [], treaties: [] };

let stub: FetchStub;
beforeEach(() => {
  stub = stubFetch({
    're:^/api/': { body: none },
    '/api/votes/senate/120/1': { body: { votes: [] } },
    '/api/votes/senate/120/2': { body: { votes: [] } },
    '/api/fingerprint/120': { body: { congress: 120, members: [], areas: [], bills: [] } },
  });
});
afterEach(() => {
  stub.restore();
  jest.useRealTimers();
});

describe.each([
  ['just after noon on January 3, 2027', Date.UTC(2027, 0, 3, 17, 5)],
  ['on January 20, 2027', Date.UTC(2027, 0, 20, 17)],
])('%s', (_, now) => {
  beforeEach(() => {
    jest.useFakeTimers({ now, doNotFake: [...FAKE_DATE_ONLY] });
  });

  test('the Congress is the 120th; only its empty lists lead back', () => {
    expect(currentCongress()).toBe(120);
    expect(notYet('bills', 119, String)).toBeNull();
    expect(notYet('bills', 120, (c) => `/?congress=${c}`)).toEqual({
      words: 'congress.gov lists no bills for the 120th Congress yet.',
      previous: { label: 'See the 119th Congress', href: '/?congress=119' },
    });
  });

  test('the bills list', async () => {
    const { result } = renderHookWithStore(() => useBillsView(parseBillsParams({})));
    await waitFor(() => expect(result.current.body).toBe('empty'));
    expect(result.current.notYet).toEqual({ words: 'congress.gov lists no bills for the 120th Congress yet.', previous: { label: 'See the 119th Congress', href: '/?congress=119' } });
  });

  test('the laws list, and a list narrowed by type or date', async () => {
    const law = renderHookWithStore(() => useBillsView(parseBillsParams({ type: 'law' })));
    await waitFor(() => expect(law.result.current.body).toBe('empty'));
    expect(law.result.current.notYet?.words).toBe('congress.gov lists no laws for the 120th Congress yet.');
    const house = renderHookWithStore(() => useBillsView(parseBillsParams({ chamber: 'house', from: '2027-01-04' })));
    await waitFor(() => expect(house.result.current.body).toBe('empty'));
    expect(house.result.current.notYet).toEqual({ words: 'No bills match these filters.', previous: { label: 'See the 119th Congress', href: '/?congress=119&chamber=house&type=hr' } });
  });

  test('the vote list starts in the 1st session, and the 2nd leads back to it', async () => {
    const first = renderHookWithStore(() => useVotesView(parseVotesParams({})));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.session).toBe(1);
    expect(first.result.current.notYet).toEqual({ words: 'No roll calls in the 1st session of the 120th Congress yet.', previous: { label: 'See the 119th Congress', href: '/votes?congress=119' } });
    const second = renderHookWithStore(() => useVotesView(parseVotesParams({ session: '2' })));
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.notYet?.previous).toEqual({ label: 'See the 1st session', href: '/votes?session=1' });
  });

  test('an empty member list: no count of zero on the map', async () => {
    const { result } = renderHookWithStore(() => useMembersView(parseMembersParams({ state: 'OR' })));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tiles.every((t) => t.value === null)).toBe(true);
    expect(result.current.notYet).toEqual({ words: 'congress.gov lists no members for the 120th Congress yet.', previous: { label: 'See the 119th Congress', href: '/members?state=OR&congress=119' } });
  });

  test('a member search with no list to match against', async () => {
    const { congress } = parseSearchParams({ q: 'Warren' });
    const { result } = renderHookWithStore(() => useMemberMatches('Warren', congress));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.notYet?.previous.href).toBe('/search?q=Warren&congress=119');
  });

  test('the fingerprint', async () => {
    const { key: _key, ...props } = parseFingerprintRoute({ congress: '120' }, {})!;
    const { result } = renderHookWithStore(() => useFingerprintView(props));
    await waitFor(() => expect(result.current.view).not.toBeNull());
    expect(result.current.notYet).toEqual({ words: 'congress.gov lists no bills or resolutions for the 120th Congress yet.', previous: { label: 'See the 119th Congress', href: '/fingerprint/119' } });
  });

  test('a browse collection', async () => {
    const { result } = renderHookWithStore(() => useCollectionView('committees', {}));
    await waitFor(() => expect(result.current.q.loading).toBe(false));
    expect(result.current.empty).toBe('No committees found for the 120th Congress yet.');
    expect(result.current.previous).toEqual({ label: 'See the 119th Congress', href: '/browse/committees?congress=119' });
  });
});
