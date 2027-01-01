import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { renderWithStore, screen } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { parseBillsParams, parseMembersParams, parseVotesParams } from '@congress/core/routeParams';
import { BillsView } from './views/BillsView';
import { CollectionView } from './browse/BrowseViews';
import { FingerprintView } from './fingerprint/FingerprintView';
import { MembersView } from './views/MembersView';
import { SearchView } from './views/SearchView';
import { VotesView } from './views/VotesView';

// Just after the 120th Congress begins, at noon Eastern on January 3, 2027: each page says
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

const back = () => screen.getByRole('link', { name: 'See the 119th Congress' });

describe('a Congress that has only just begun', () => {
  test('bills', async () => {
    renderWithStore(<BillsView {...parseBillsParams({})} />);
    expect(await screen.findByText('congress.gov lists no bills for the 120th Congress yet.')).toBeInTheDocument();
    expect(back()).toHaveAttribute('href', '/?congress=119');
  });

  test('an empty list of a past Congress has nothing earlier to offer', async () => {
    renderWithStore(<BillsView {...parseBillsParams({ congress: '119' })} />);
    expect(await screen.findByText('No bills match these filters.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^See the/ })).toBeNull();
  });

  test('votes: no counts, charts or "match"', async () => {
    const { key, ...props } = parseVotesParams({});
    renderWithStore(<VotesView key={key} {...props} />);
    expect(await screen.findByText('No roll calls in the 1st session of the 120th Congress yet.')).toBeInTheDocument();
    expect(back()).toHaveAttribute('href', '/votes?congress=119');
    expect(screen.queryByText('Margin of each vote')).toBeNull();
    expect(screen.queryByText('House votes')).toBeNull();
    expect(screen.queryByText('No roll calls match.')).toBeNull();
  });

  test('members', async () => {
    renderWithStore(<MembersView {...parseMembersParams({})} />);
    expect(await screen.findByText('congress.gov lists no members for the 120th Congress yet.')).toBeInTheDocument();
    expect(back()).toHaveAttribute('href', '/members?congress=119');
    expect(screen.queryByText(/no members$/)).toBeNull();
  });

  test('a member search', async () => {
    renderWithStore(<SearchView q="Warren" congress={120} />);
    expect(await screen.findByText('congress.gov lists no members for the 120th Congress yet.')).toBeInTheDocument();
    expect(back()).toHaveAttribute('href', '/search?q=Warren&congress=119');
  });

  test('the fingerprint: no zeroes', async () => {
    renderWithStore(<FingerprintView congress={120} scope={{ party: '', state: '', chamber: '' }} area="" offset={0} />);
    expect(await screen.findAllByText('congress.gov lists no bills or resolutions for the 120th Congress yet.')).toHaveLength(2);
    expect(back()).toHaveAttribute('href', '/fingerprint/119');
    expect(screen.queryByText('of 0 who served')).toBeNull();
  });

  test('a browse collection: no chart left loading', async () => {
    renderWithStore(<CollectionView colKey="meetings" params={{}} />);
    // under the list, and said in the status line
    expect(await screen.findAllByText('No committee meetings found for the 120th Congress yet.')).toHaveLength(2);
    expect(back()).toHaveAttribute('href', '/browse/meetings?congress=119');
    expect(screen.queryByText('Committee calendar')).toBeNull();
  });
});
