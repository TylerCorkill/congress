import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { congressApi } from '@congress/api/generated';
import { senateApi } from '@congress/core/store/senateApi';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { rollCall, senateVote301, senateVoteList, senateVoteListItem, voteMember } from '@congress/test-utils/fixtures/senate';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { seatScene } from '@congress/core/charts/seats';
import { partyTotalsOf, type RollCall, type SenateVoteListItem } from '@congress/core/votes';
import { SenateVoteView } from './SenateVoteView';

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
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const props = { congress: 119, session: 2, roll: 301 };
const VOTE = '/api/vote/senate/119/2/301';
const MENU = '/api/votes/senate/119/2';
const item = (over: Partial<SenateVoteListItem> = {}) => senateVoteListItem({ roll: 301, date: '2026-12-10', issue: 'PN1272-16', result: 'Confirmed', title: 'Confirmation: Zachary Paul West', ...over });

// One vote and its menu; demo unless said otherwise (no bill or member requests).
function show(over: Partial<RollCall> = {}, menu = [item()], { demoKey = true } = {}) {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-20T12:00:00Z'));
  stub = stubFetch({
    [VOTE]: { body: senateVote301(over) },
    [MENU]: { body: senateVoteList({ session: 2, votes: menu }) },
    '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) },
    '/api/cg/bill/119/hr/2347': { body: billEnvelope(billDetail({ number: '2347', title: 'The bill as it is now' })) },
  });
  return renderWithStore(<SenateVoteView {...props} />, demoKey ? { config: { demoKey: true } } : undefined);
}
const ready = () => screen.findByRole('heading', { name: 'How the Senate voted' });
const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;
const band = () => screen.getByRole('heading', { level: 1 }).closest('[data-band]')!.textContent!.replaceAll('\u00a0', ' ');
// `yes` Republicans and `no` Democrats.
const split = (yes: number, no: number) =>
  Array.from({ length: yes + no }, (_, i) => voteMember({ name: `S${i}`, lastName: `S${i}`, lisId: `S${i}`, bioguideId: undefined, party: i < yes ? 'R' : 'D', vote: i < yes ? 'Yes' : 'No' }));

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

describe('SenateVoteView', () => {
  test('a confirmation: band, actions, totals, seats, parties, facts, members and source', async () => {
    show();
    await ready();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Zachary Paul West');
    expect(band()).toContain('Senate vote 301');
    expect(band()).toContain('The Senate confirmed the nominee 51 to 46 on December 10.');
    expect(screen.getAllByRole('heading').map((h) => `${h.tagName} ${h.textContent}`).slice(1)).toEqual(['H2 How the Senate voted', 'H2 By party', 'H2 At a glance', 'H2 How each member voted']);
    const members = senateVote301().members;
    expect(screen.getByRole('img')).toHaveAccessibleName(seatScene(partyTotalsOf(members), 640).label);
    expect(seats()!.querySelectorAll('circle')).toHaveLength(members.length);
    expect(screen.getByText('Republican, yes')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Show data table' });
    button.focus();
    await userEvent.setup().keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Hide data table' })).toBeInTheDocument();
    expect(screen.getAllByRole('table', { name: 'Votes by party' })).toHaveLength(2);
    await userEvent.setup().keyboard('{Enter}');
    expect(screen.queryByText(/Yea|Nay/)).toBeNull();
    expect(within(screen.getByRole('table', { name: 'Votes by party' })).getByRole('row', { name: /Total/ })).toHaveTextContent('Total51463');
    expect(fact('Needed')).toHaveTextContent('A simple majority');
    expect(screen.getByRole('link', { name: 'PN1272-16' })).toHaveAttribute('href', '/nomination/119/1272-16');
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 300' })).toHaveAttribute('href', '/vote/senate/119/2/300');
    // the menu's highest roll is this one
    await waitFor(() => expect(screen.queryByRole('link', { name: /Next roll call/ })).toBeNull());
    expect(screen.getByRole('link', { name: 'Open on senate.gov' })).toBeInTheDocument();
    expect(screen.getByText(/link to their member pages with an API key/)).toBeInTheDocument();
    expect(screen.getByText('senate.gov roll-call XML · /api/vote/senate/119/2/301')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
  }, 15_000);

  test.each([
    ['an empty member list', []],
    ['nobody voting yes or no', [voteMember({ vote: 'Present' }), voteMember({ vote: 'Not Voting' })]],
  ])('%s: no seat chart', async (_, members) => {
    show({ members });
    expect(await screen.findByRole('heading', { name: 'How each member voted' })).toBeInTheDocument();
    noSeatChart();
  });

  test('with a key, senators link to their pages and there is no note', async () => {
    show({ members: [voteMember({ bioguideId: undefined })] }, [item()], { demoKey: false });
    expect(await screen.findByRole('link', { name: 'Wyden' })).toHaveAttribute('href', '/member/W000779');
    expect(screen.queryByText(/with an API key/)).toBeNull();
  });

  test('an amendment to a bill is titled with the bill, and lists both', async () => {
    show(
      { document: undefined, documentTitle: undefined, amendment: 'S.Amdt. 6883', amendmentTo: 'H.R. 2347', questionShort: 'On the Amendment', resultShort: 'Amendment Agreed to' },
      [item({ issue: 'H.R. 2347', title: 'Something else' })],
      { demoKey: false },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'The bill as it is now' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'S.Amdt. 6883' })).toHaveAttribute('href', '/amendment/119/samdt/6883');
    expect(screen.getByRole('link', { name: 'H.R. 2347' })).toHaveAttribute('href', '/bill/119/hr/2347');
  });

  test('an impeachment: yes and no, with what a yes means said once', async () => {
    show({ document: undefined, documentTitle: undefined, questionShort: 'Guilty or Not Guilty', resultShort: 'Not Guilty', members: split(48, 52) }, [item({ issue: '' })]);
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Guilty or Not Guilty' })).toBeInTheDocument();
    expect(screen.getAllByText(/A yes is a vote of guilty\./)).toHaveLength(1);
    expect(within(screen.getByRole('table')).getByRole('row', { name: /Total/ })).toHaveTextContent('Total48520');
  }, 15_000);

  test('a treaty', async () => {
    show(
      { document: 'Treaty Doc. 117-3', documentTitle: 'Protocols', questionShort: 'On the Resolution of Ratification', resultShort: 'Resolution of Ratification Agreed to', majority: '2/3' },
      [item({ issue: 'Treaty Doc. 117-3', title: 'Resolution of Ratification for Treaty Document No. 117-3' })],
    );
    await ready();
    expect(screen.getByRole('link', { name: 'Treaty Doc. 117-3' })).toHaveAttribute('href', '/treaty/117/3');
    expect(fact('Needed')).toHaveTextContent('Two thirds');
  });

  test('cloture never says passed or confirmed', async () => {
    show({ questionShort: 'On the Cloture Motion', resultShort: 'Cloture Motion Agreed to', majority: '3/5' }, [item({ result: 'Agreed to', title: 'Motion to Invoke Cloture: Zachary Paul West' })]);
    await ready();
    expect(band()).toContain('Cloture Motion Agreed to, 51 to 46, on December 10.');
    expect(band()).not.toMatch(/passed|confirmed/i);
    expect(fact('Needed')).toHaveTextContent('Three fifths');
  });

  test('a measure with nothing to link to has no fact of its own', async () => {
    show({ document: 'Quorum call', questionShort: 'On Something' }, [item({ issue: 'Quorum call', title: 'Live quorum' })]);
    await ready();
    expect(screen.queryByText(/^(Bill|Nomination|Treaty)$/, { selector: 'dt' })).toBeNull();
  });

  test('without a menu entry the vote still shows, with a next link', async () => {
    show({}, []);
    await ready();
    expect(fact('Result')).toHaveTextContent('Nomination Confirmed');
    expect(screen.getByRole('link', { name: 'Next roll call, vote 302' })).toBeInTheDocument();
  });

  test('a first roll call has no previous link', async () => {
    stub = stubFetch({ '/api/vote/senate/119/2/1': { body: rollCall({ roll: 1 }) }, [MENU]: { body: senateVoteList() } });
    renderWithStore(<SenateVoteView {...props} roll={1} />, { config: { demoKey: true } });
    await ready();
    expect(screen.queryByRole('link', { name: /Previous roll call/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 2' })).toBeInTheDocument();
  });

  test('loading, then a failure with a retry under the named band', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ [VOTE]: { status: 404, body: { error: 'Roll call not found' } }, [MENU]: { body: senateVoteList() } });
    const release = stub.hold(VOTE);
    renderWithStore(<SenateVoteView {...props} />, { config: { demoKey: true } });
    expect(screen.getByRole('status')).toHaveTextContent('Loading Senate vote 301');
    noSeatChart();
    expect(screen.getByRole('heading', { level: 1, name: 'Senate vote 301' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('alert')).toHaveTextContent('Roll call not found');
    noSeatChart();
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 300' })).toBeInTheDocument();
    stub.restore();
    stub = stubFetch({ [VOTE]: { body: senateVote301() }, [MENU]: { body: senateVoteList() } });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await ready()).toBeInTheDocument();
  });
});

describe('SenateVoteView after a refresh that failed', () => {
  test('keeps the vote, says so, and trying again clears it', async () => {
    const { store } = show();
    await ready();
    stub.set({ [VOTE]: { status: 500, body: { error: 'Upstream is down' } } });
    await again(store);
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How the Senate voted' })).toBeInTheDocument();
    stub.set({ [VOTE]: { body: senateVote301() } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
    // the button is gone: focus is not dropped on the page
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});
