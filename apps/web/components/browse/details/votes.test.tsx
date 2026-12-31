import { afterAll, afterEach, beforeAll, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { congressApi } from '@congress/api/generated';
import { senateApi } from '@congress/core/store/senateApi';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { houseVote355, houseVoteDetailSparse, houseVoteEnvelope, houseVoteMembers, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { HouseVoteView } from './votes';

// jsdom lays nothing out, and the seat chart draws nothing without a width.
const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')!;
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 640 });
});
afterAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
});

const seats = () => screen.queryByRole('img', { name: /one circle each/ });
const noSeatChart = () => {
  expect(seats()).toBeNull();
  expect(document.querySelector('.seat-chart')).toBeNull();
  expect(screen.queryByRole('button', { name: /data table/ })).toBeNull();
};

let stub: FetchStub;
afterEach(() => stub?.restore());

const VOTE = '/api/cg/house-vote/119/2/355';
const MEMBERS = `${VOTE}/members`;
const props = { congress: 119, session: 2 as const, roll: 355 };

const routes = (over: StubRoutes = {}, detail = houseVote355()): StubRoutes => ({
  [VOTE]: { body: houseVoteEnvelope(detail) },
  [MEMBERS]: { body: houseVoteMembersEnvelope(houseVoteMembers()) },
  '/api/cg/house-vote/119/2': { body: houseVotesEnvelope(undefined, { pagination: { count: 362 } }) },
  '/api/cg/bill/119/hr/11270': { body: billEnvelope(billDetail({ title: 'Farm, Food, and National Security Act of 2026' })) },
  ...over,
});

const headings = () => screen.getAllByRole('heading').map((h) => `${h.tagName} ${h.textContent}`);
const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;

// Asks again for everything the page has asked for, past the cache, as a refetch does.
const again = (store: ReturnType<typeof renderWithStore>['store']) =>
  act(async () => {
    for (const api of [congressApi, senateApi]) {
      for (const q of Object.values(store.getState()[api.reducerPath].queries)) {
        const endpoint = api.endpoints[q!.endpointName as never] as unknown as { initiate: (a: unknown, o: object) => Parameters<typeof store.dispatch>[0] };
        store.dispatch(endpoint.initiate(q!.originalArgs, { forceRefetch: true, subscribe: false }));
      }
    }
  });

describe('HouseVoteView', () => {
  test('the full page: band, actions, totals, parties, facts, members and source', async () => {
    stub = stubFetch(routes());
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Farm, Food, and National Security Act of 2026' })).toBeInTheDocument();
    expect(screen.getByText('House vote 355')).toBeInTheDocument();
    expect(screen.getByText(/The House passed it 376\s+to\s+43 on December\s+11/)).toBeInTheDocument();
    expect(screen.getByText(/Every Democrat who voted said yes\. One in five Republicans who voted said no\./)).toBeInTheDocument();
    expect(headings()).toEqual([
      'H1 Farm, Food, and National Security Act of 2026',
      'H2 How the House voted',
      'H2 By party',
      'H2 At a glance',
      'H2 How each member voted',
    ]);
    const table = screen.getByRole('table', { name: 'Votes by party' });
    expect(within(table).getByRole('row', { name: /Total/ })).toHaveTextContent('Total3764312');
    expect(screen.getByRole('link', { name: 'H.R. 11270' })).toHaveAttribute('href', '/bill/119/hr/11270');
    expect(screen.getByRole('link', { name: '119th Congress, 2nd session' })).toHaveAttribute('href', expect.stringContaining('/votes?'));
    expect(fact('Question')).toHaveTextContent('On passage');
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 354' })).toHaveAttribute('href', '/house-vote/119/2/354');
    expect(screen.getByRole('link', { name: 'Next roll call, vote 356' })).toHaveAttribute('href', '/house-vote/119/2/356');
    expect(screen.getByRole('link', { name: 'Clerk XML' })).toHaveAttribute('href', 'https://clerk.house.gov/evs/2025/roll190.xml');
    expect(await screen.findByRole('link', { name: /Arrington/ })).toBeInTheDocument();
    expect(screen.getByText('api.congress.gov/v3/house-vote/119/2/355')).toBeInTheDocument();
    // The seat chart draws the member list: one of each vote, an Independent voting present.
    expect(screen.getByRole('img')).toHaveAccessibleName(
      '4 members, one circle each, grouped by party. Filled circles voted yes, outlined circles voted no, small gray dots did not vote or voted present. Democrats: 0 yes, 1 no, 1 not voting. Independents: 0 yes, 0 no, 0 not voting, 1 present. Republicans: 1 yes, 0 no, 0 not voting.',
    );
    expect(seats()!.querySelectorAll('circle')).toHaveLength(4);
    expect(screen.getByText('Democrat, no')).toBeInTheDocument();
    screen.getByRole('button', { name: 'Show data table' }).focus();
    await userEvent.setup().keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Hide data table' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
  }, 10_000);

  test('sparse: no bill, question, source or parties', async () => {
    stub = stubFetch(routes({}, houseVoteDetailSparse({ sessionNumber: 2, rollCallNumber: 355 })));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('heading', { name: 'At a glance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'House vote 355' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Clerk XML' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'How the House voted' })).toBeNull();
    expect(screen.queryByRole('table', { name: 'Votes by party' })).toBeNull();
  });

  test('loading, then an error with a retry', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes({ [VOTE]: { status: 500, body: { error: 'upstream broke' } } }));
    const release = stub.hold(VOTE);
    renderWithStore(<HouseVoteView {...props} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading House vote 355');
    noSeatChart();
    expect(screen.getByRole('heading', { level: 1, name: 'House vote 355' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
    release();
    expect(await screen.findByRole('alert')).toHaveTextContent('This vote can’t be shownupstream broke');
    noSeatChart();
    expect(screen.getByRole('heading', { level: 1, name: 'House vote 355' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 354' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 356' })).toBeInTheDocument();
    stub.restore();
    stub = stubFetch(routes());
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'How the House voted' })).toBeInTheDocument();
  });

  test('before the 115th Congress the message says why, with nothing to retry', async () => {
    stub = stubFetch({});
    renderWithStore(<HouseVoteView congress={114} session={1} roll={5} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('from the 115th Congress (2017) on');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the official roll call' })).toHaveAttribute('href', 'https://clerk.house.gov/Votes/20155');
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 4' })).toHaveAttribute('href', 'https://clerk.house.gov/Votes/20154');
  });

  test('members fail on their own, and can be retried', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes({ [MEMBERS]: { status: 500, body: { error: 'members broke' } } }));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('members broke');
    noSeatChart();
    expect(screen.getByRole('heading', { name: 'How the House voted' })).toBeInTheDocument();
    stub.restore();
    stub = stubFetch(routes());
    const release = stub.hold(MEMBERS);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Loading how members voted')).toBeInTheDocument();
    noSeatChart();
    release();
    expect(await screen.findByRole('link', { name: /Arrington/ })).toBeInTheDocument();
  });

  test('members answered with nothing', async () => {
    stub = stubFetch(routes({ [MEMBERS]: { body: {} } }));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Member votes unavailable.');
  });

  test.each([
    ['an empty member list', []],
    ['nobody voting yes or no', houseVoteMembers().results!.slice(2)],
  ])('%s: no seat chart', async (_, results) => {
    stub = stubFetch(routes({ [MEMBERS]: { body: houseVoteMembersEnvelope(houseVoteMembers({ results })) } }));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('heading', { name: 'How the House voted' })).toBeInTheDocument();
    expect(await screen.findByRole('searchbox', { name: 'Name or state' })).toBeInTheDocument();
    noSeatChart();
  });

  test('the first vote has no previous, the last no next', async () => {
    stub = stubFetch({
      ...routes(),
      '/api/cg/house-vote/119/2/1': { body: houseVoteEnvelope(houseVote355({ rollCallNumber: 1 })) },
      '/api/cg/house-vote/119/2/362': { body: houseVoteEnvelope(houseVote355({ rollCallNumber: 362 })) },
    });
    const first = renderWithStore(<HouseVoteView {...props} roll={1} />);
    expect(await screen.findByRole('link', { name: 'Next roll call, vote 2' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Previous roll call/ })).toBeNull();
    first.unmount();
    renderWithStore(<HouseVoteView {...props} roll={362} />);
    expect(await screen.findByRole('link', { name: 'Previous roll call, vote 361' })).toBeInTheDocument();
    await screen.findByRole('heading', { name: /Farm/ });
    expect(screen.queryByRole('link', { name: /Next roll call/ })).toBeNull();
  });

  const count = (type: 'R' | 'D', presentTotal: number, notVotingTotal: number) => ({ party: { type }, voteParty: type, yeaTotal: 0, nayTotal: 0, presentTotal, notVotingTotal });

  test('a Speaker election: no totals and no party table', async () => {
    stub = stubFetch(routes({}, houseVote355({ voteQuestion: 'Election of the Speaker', result: 'Johnson (LA)', legislationType: undefined, legislationNumber: undefined, votePartyTotal: [count('R', 1, 0)] })));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Election of the Speaker' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'How the House voted' })).toBeNull();
    expect(screen.queryByRole('table', { name: 'Votes by party' })).toBeNull();
    expect(fact('Result')).toHaveTextContent('Johnson (LA)');
  });

  test('a quorum call: no totals, a party table only for those present', async () => {
    stub = stubFetch(routes({}, houseVote355({ voteQuestion: 'Call of the House', legislationType: undefined, legislationNumber: undefined, votePartyTotal: [count('R', 215, 3), count('D', 213, 2)] })));
    renderWithStore(<HouseVoteView {...props} />);
    expect(await screen.findByRole('table', { name: 'Votes by party' })).toHaveTextContent('Present');
    expect(screen.queryByRole('heading', { name: 'How the House voted' })).toBeNull();
  });

  test('on the demo key: no bill request, and next shows without the session count', async () => {
    stub = stubFetch(routes());
    renderWithStore(<HouseVoteView {...props} />, { config: { demoKey: true } });
    expect(await screen.findByRole('heading', { level: 1, name: 'H.R. 11270' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 356' })).toBeInTheDocument();
    expect(stub.callsTo('/api/cg/bill/119/hr/11270')).toHaveLength(0);
    expect(stub.callsTo('/api/cg/house-vote/119/2')).toHaveLength(0);
  });
});

describe('HouseVoteView after a refresh that failed', () => {
  test('keeps the vote, says so, and trying again clears it', async () => {
    stub = stubFetch(routes());
    const { store } = renderWithStore(<HouseVoteView {...props} />);
    await screen.findByRole('heading', { name: 'How the House voted' });
    stub.set({ [VOTE]: { status: 500, body: { error: 'Upstream is down' } } });
    await again(store);
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How the House voted' })).toBeInTheDocument();
    stub.set({ [VOTE]: { body: houseVoteEnvelope(houseVote355()) } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });
});
