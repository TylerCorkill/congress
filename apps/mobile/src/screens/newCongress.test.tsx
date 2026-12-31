import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { parseBillsParams, parseMembersParams, parseSearchParams, parseVotesParams } from '@congress/core/routeParams';
import { BillsScreen } from './BillsScreen';
import { CollectionScreen } from './browse/BrowseScreens';
import { FingerprintScreen } from './fingerprint/FingerprintScreen';
import { MembersScreen } from './MembersScreen';
import { SearchScreen } from './SearchScreen';
import { VotesScreen } from './VotesScreen';

// Just after the 120th Congress begins, at noon Eastern on January 3, 2027: each screen says
// there is nothing yet and leads to the 119th.

const none = { pagination: { count: 0 }, bills: [], laws: [], members: [], houseRollCallVotes: [], meetings: [], committeeMeetings: [] };

let stub: FetchStub;
beforeEach(() => {
  jest.useFakeTimers({
    now: Date.UTC(2027, 0, 3, 17, 5),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'],
  });
  stub = stubFetch({
    're:^/api/': { body: none },
    '/api/votes/senate/120/1': { body: { votes: [] } },
    '/api/fingerprint/120': { body: { congress: 120, members: [], areas: [], bills: [] } },
  });
});
afterEach(() => {
  stub.restore();
  jest.useRealTimers();
});

const back = () => screen.getByText('See the 119th Congress');

describe('a Congress that has only just begun', () => {
  test('bills', async () => {
    await renderWithStore(<BillsScreen params={parseBillsParams({})} />);
    expect(await screen.findByText('congress.gov lists no bills for the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
  });

  test('an empty list of a past Congress has nothing earlier to offer', async () => {
    await renderWithStore(<BillsScreen params={parseBillsParams({ congress: '119' })} />);
    expect(await screen.findByText('No bills match these filters.')).toBeTruthy();
    expect(screen.queryByText(/^See the/)).toBeNull();
  });

  test('votes: no counts or charts', async () => {
    const { key, ...props } = parseVotesParams({});
    await renderWithStore(<VotesScreen key={key} {...props} />);
    expect(await screen.findByText('No roll calls in the 1st session of the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
    expect(screen.queryByText('Margin of each vote')).toBeNull();
  });

  test('members', async () => {
    await renderWithStore(<MembersScreen params={parseMembersParams({})} />);
    expect(await screen.findByText('congress.gov lists no members for the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
  });

  test('a member search', async () => {
    await renderWithStore(<SearchScreen {...parseSearchParams({ q: 'Warren' })} />);
    expect(await screen.findByText('congress.gov lists no members for the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
  });

  test('the fingerprint', async () => {
    await renderWithStore(<FingerprintScreen congress={120} scope={{ party: '', state: '', chamber: '' }} area="" offset={0} />);
    expect(await screen.findByText('congress.gov lists no bills or resolutions for the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
  });

  test('a browse collection: no chart left loading', async () => {
    await renderWithStore(<CollectionScreen colKey="meetings" params={{}} />);
    expect(await screen.findByText('No committee meetings found for the 120th Congress yet.')).toBeTruthy();
    expect(back()).toBeTruthy();
    expect(screen.queryByText('Show charts')).toBeNull();
  });
});
