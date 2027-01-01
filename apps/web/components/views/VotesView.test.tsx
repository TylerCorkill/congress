import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { houseVoteEnvelope, houseVoteListItem, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { senateVoteList } from '@congress/test-utils/fixtures/senate';
import { currentCongress } from '@congress/core/format';
import type { VoteListRow } from '@congress/core/votes';
import * as votesHook from '@congress/core/views/votes';
import type { PartyLinePoint } from '@congress/core/views/votes';
import { VotesView } from './VotesView';

jest.mock('@congress/core/views/votes', () => ({ ...jest.requireActual<object>('@congress/core/views/votes'), useVotesView: jest.fn() }));
type VM = ReturnType<typeof votesHook.useVotesView>;
const useVotesView = jest.mocked(votesHook.useVotesView);

const item = (over: Partial<VoteListRow> = {}): VoteListRow => ({
  key: 'Senate-1-5',
  number: 'Senate vote 5',
  date: 'Mar 4',
  title: 'Jane Roe',
  href: '/vote/senate/119/1/5',
  question: 'On the Nomination',
  measureLabel: '',
  measureHref: null,
  yes: 60,
  no: 40,
  result: 'Confirmed',
  totals: 'known',
  totalsNote: undefined,
  ...over,
} as VoteListRow);

const row = { chamber: 'Senate' as const, congress: 119, session: 1 as const, roll: 5, date: '2025-03-04', question: 'On the Nomination', issue: 'PN 5', title: 'Jane Roe', result: 'Confirmed', yes: 60, no: 40 };
const point: PartyLinePoint = { row, d: 0.95, r: 0.1, passed: true, href: '/vote/senate/119/1/5', D: [40, 2], R: [3, 45] };

const vm = (over: Partial<VM> = {}): VM => {
  const rows = [row, { ...row, chamber: 'House' as const, roll: 9 }];
  return {
    chamber: '',
    congress: currentCongress(),
    session: 1,
    result: '',
    sort: '',
    offset: 0,
    pageSize: 50,
    demoKey: false,
    intro: 'Every recorded vote in the House and Senate, newest first.',
    listHeading: 'Latest votes',
    countLine: 'Showing 2 of 2 votes in the 119th Congress, 1st session',
    thisYear: { title: 'This year', house: 355, senate: 306, latest: 'Dec 11' },
    loading: false,
    errors: [],
    noVotes: false,
    emptyText: 'No roll calls match.',
    page: rows,
    sorted: rows,
    items: [item()],
    pageFilter: '',
    setPageFilter: jest.fn(),
    mapTotal: 2,
    houseTotal: 1,
    houseLoaded: 1,
    wantAll: false,
    loadAllHouse: jest.fn(),
    marginRows: rows,
    chambers: new Set(['Senate', 'House']),
    mapAll: false,
    mapEveryVote: jest.fn(),
    points: [point],
    failedCount: 0,
    retry: jest.fn(),
    setChamber: jest.fn(),
    setSession: jest.fn(),
    setResult: jest.fn(),
    setSort: jest.fn(),
    pageHref: (o: number) => `/votes?offset=${o}`,
    open: jest.fn(),
    openHref: jest.fn(),
    ...over,
  } as unknown as VM;
};
const props = { chamber: '' as const, congress: currentCongress(), session: 0, result: '', sort: '', offset: 0 };
const show = (over: Partial<VM> = {}, extra: Partial<typeof props> = {}, config = { demoKey: false }) => {
  const model = vm(over);
  useVotesView.mockReturnValue(model);
  return { model, ...renderWithStore(<VotesView {...props} {...extra} />, { config }) };
};
beforeEach(() => {
  useVotesView.mockReset();
});

// the margin chart draws one image, the map another
const margins = () => screen.getByRole('img', { name: /roll calls by date/ });
const more = () => screen.getByRole('button', { name: /^More filters/ });

describe('VotesView', () => {
  test('the title, the intro, the frame, the list and the source in plain words', () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Votes' })).toBeInTheDocument();
    expect(screen.getByText('Every recorded vote in the House and Senate, newest first.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This year' })).toBeInTheDocument();
    expect(screen.getAllByRole('definition').map((e) => e.textContent)).toEqual(['355', '306', 'Dec 11']);
    expect(screen.getByRole('heading', { name: 'Latest votes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Jane Roe' })).toHaveAttribute('href', '/vote/senate/119/1/5');
    expect(screen.getByTestId('vote-row')).toHaveTextContent('Senate vote 5');
    expect(screen.getByText(votesHook.VOTES_TEXT.source)).toBeInTheDocument();
  });

  test('the count line is a live region', () => {
    show();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 2 votes in the 119th Congress, 1st session');
  });

  test('a row with nothing but its totals on the way, and one with a measure', () => {
    show({ items: [item({ key: 'a', date: '', question: '', yes: undefined, no: undefined, result: '', totals: 'loading' }), item({ key: 'b', title: 'A bill', measureLabel: 'H.R. 1', measureHref: '/bill/119/hr/1' })] });
    expect(screen.getByText('Totals loading')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
  });

  test('the frame is left out when nothing is known yet', () => {
    show({ thisYear: { title: 'This year' } });
    expect(screen.queryByRole('heading', { name: 'This year' })).toBeNull();
  });

  test('loading: placeholders for the list and the margins, and no pager; the filters stay', () => {
    show({ loading: true, countLine: '', sort: 'margin', houseLoaded: 0 });
    // said once: by the count line, not by the rows' own label
    expect(screen.getAllByRole('status').filter((e) => e.textContent === 'Loading roll calls…')).toHaveLength(1);
    expect(screen.getAllByText('Loading roll calls…')).toHaveLength(2);
    expect(screen.getByText('Loading tallies…')).toBeInTheDocument();
    expect(screen.queryByTestId('vote-row')).toBeNull();
    expect(screen.queryByText(/sort by margin/)).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Map every vote' })).toBeDisabled();
  });

  test('errors are shown and an empty page says what happened', () => {
    show({ errors: ['Senate list failed'], emptyText: 'No roll calls loaded.', page: [], items: [], sorted: [] });
    expect(screen.getByText('Senate list failed')).toBeInTheDocument();
    expect(screen.getByText('No roll calls loaded.')).toBeInTheDocument();
  });

  test('an empty page without errors says none match', () => {
    show({ page: [], items: [], sorted: [] });
    expect(screen.getByText('No roll calls match.')).toBeInTheDocument();
  });

  test('with no votes to be had there are no charts, and the list says why', () => {
    show({ noVotes: true, emptyText: votesHook.HOUSE_VOTES_SINCE, page: [], items: [], sorted: [] });
    expect(screen.getByText(votesHook.HOUSE_VOTES_SINCE)).toBeInTheDocument();
    expect(screen.queryByText('Where the parties split')).toBeNull();
    expect(screen.queryByText('Margin of each vote')).toBeNull();
  });

  test('pages of 50 votes', () => {
    show({ sorted: Array(120).fill(row) as VM['sorted'] });
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Next/ })).toHaveAttribute('href', '/votes?offset=50');
  });

  test('the page filter and chamber show; the rest is under "More filters", closed', async () => {
    const user = userEvent.setup();
    const { model } = show();
    expect(screen.queryByRole('group', { name: 'More filters' })).toBeNull();
    expect(more()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Clear filters' })).toBeNull();
    await user.type(screen.getByRole('searchbox', { name: 'Filter this page' }), 'x');
    expect(model.setPageFilter).toHaveBeenCalledWith('x');
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Senate' }));
    expect(model.setChamber).toHaveBeenCalledWith('senate');
  });

  test('"More filters" changes the Congress, session, result and sort', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { model, navigator } = show();
    await user.click(more());
    await user.click(screen.getByRole('radio', { name: '2nd session' }));
    expect(model.setSession).toHaveBeenCalledWith('2');
    await user.click(screen.getByRole('button', { name: /Result/ }));
    await user.click(await screen.findByRole('option', { name: 'Failed or rejected' }));
    expect(model.setResult).toHaveBeenCalledWith('failed');
    await user.click(screen.getByRole('button', { name: /Sort/ }));
    await user.click(await screen.findByRole('option', { name: 'Closest margin' }));
    expect(model.setSort).toHaveBeenCalledWith('margin');
    await user.click(screen.getByRole('button', { name: /Congress$/ }));
    await user.click(screen.getByRole('option', { name: new RegExp(`^${now - 1}(st|nd|rd|th) `) }));
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
  });

  test('counts the settings on and clears them, keeping the chamber', () => {
    show({ chamber: 'house', congress: 118, result: 'passed', sort: 'margin' }, { session: 2 });
    expect(more()).toHaveTextContent('More filters, 4 on');
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/votes?chamber=house');
  });

  test('the margin chart opens a roll call; missing House tallies can be loaded', async () => {
    const user = userEvent.setup();
    const { model } = show({ houseTotal: 10, houseLoaded: 4 });
    fireEvent.click(margins().querySelector('[style*="cursor"]')!);
    expect(model.open).toHaveBeenCalledWith(expect.objectContaining({ roll: expect.any(Number) }));
    expect(screen.getByText(/6 House roll calls not charted yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load every House tally' }));
    expect(model.loadAllHouse).toHaveBeenCalled();
  });

  test('once everything is wanted there is no load button', () => {
    show({ houseTotal: 10, houseLoaded: 4, wantAll: true });
    expect(screen.queryByRole('button', { name: 'Load every House tally' })).toBeNull();
  });

  test('an empty margin chart says nothing is loaded yet', () => {
    show({ marginRows: [], chambers: new Set() });
    expect(screen.getByText('No tallies loaded yet.')).toBeInTheDocument();
  });

  test('the party map says what it will show until asked for', async () => {
    const user = userEvent.setup();
    const { model } = show();
    expect(screen.getByRole('heading', { name: 'Where the parties split' })).toBeInTheDocument();
    expect(screen.getByText(votesHook.VOTES_TEXT.mapText)).toBeInTheDocument();
    expect(screen.queryByText(/votes loaded/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Map every vote' }));
    expect(model.mapEveryVote).toHaveBeenCalled();
    // the button goes away, so focus is on the line that will count the votes
    expect(screen.getByText(votesHook.VOTES_TEXT.mapNote)).toHaveFocus();
    expect(screen.getByText(votesHook.VOTES_TEXT.mapNote)).toHaveAttribute('aria-live', 'polite');
  });

  test('once asked for it says how far it has got and opens a vote', () => {
    const { model } = show({ mapAll: true });
    expect(screen.getByText('1 of 2 votes loaded')).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(screen.getAllByRole('img')[0].querySelector('[style*="cursor"]')!);
    expect(model.openHref).toHaveBeenCalledWith('/vote/senate/119/1/5');
    expect(screen.queryByRole('button', { name: 'Map every vote' })).toBeNull();
  });

  test('a map with nothing yet draws no chart', () => {
    show({ mapAll: true, points: [], marginRows: [] });
    expect(screen.getByText('0 of 2 votes loaded')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  test('votes that failed are counted and can be tried again', async () => {
    const user = userEvent.setup();
    const { model } = show({ mapAll: true, failedCount: 3 });
    expect(screen.getByText('3 votes could not be loaded.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(model.retry).toHaveBeenCalled();
    expect(document.activeElement).toHaveAttribute('aria-live', 'polite');
  });

  test('demo key: the charts say they need a key', () => {
    show({ demoKey: true, marginRows: [] }, {}, { demoKey: true });
    expect(screen.getByText(/Charting House margins needs/)).toBeInTheDocument();
    expect(screen.getByText(/The party-line map needs/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Map every vote' })).toBeNull();
  });

  test('the margin sort says what is loading, or the demo key’s limit', () => {
    const first = show({ sort: 'margin', houseTotal: 10, houseLoaded: 4 });
    expect(screen.getByText('Loading House tallies to sort by margin: 4 of 10.')).toBeInTheDocument();
    first.unmount();
    const second = show({ sort: 'margin', demoKey: true, houseTotal: 3 }, {}, { demoKey: true });
    expect(screen.getByText(/House roll calls sort last/)).toBeInTheDocument();
    second.unmount();
    show({ sort: 'margin', houseTotal: 3, houseLoaded: 3 });
    expect(screen.queryByText(/sort by margin/)).toBeNull();
    expect(screen.queryByText(/sort last/)).toBeNull();
  });
});

describe('VotesView with its own hook', () => {
  let stub: FetchStub;
  afterEach(() => stub?.restore());
  const C = currentCongress();

  test('filters the page’s rows, and asks for no map records until the button is pressed', async () => {
    useVotesView.mockImplementation(jest.requireActual<typeof votesHook>('@congress/core/views/votes').useVotesView);
    stub = stubFetch({
      [`/api/cg/house-vote/${C}/1`]: { body: houseVotesEnvelope([{ ...houseVoteListItem(), congress: C, sessionNumber: 1 }]) },
      [`/api/cg/house-vote/${C}/1/190`]: { body: houseVoteEnvelope() },
      [`/api/votes/senate/${C}/1`]: { body: senateVoteList() },
    });
    const user = userEvent.setup();
    renderWithStore(<VotesView {...props} session={1} />, { config: { demoKey: false } });
    await waitFor(() => expect(screen.getAllByTestId('vote-row').length).toBeGreaterThan(1));
    const senateDetails = () => stub.calls.filter((c) => c.path.startsWith('/api/vote/senate/'));
    expect(senateDetails()).toHaveLength(0);
    await user.type(screen.getByRole('searchbox', { name: 'Filter this page' }), 'zzzz');
    expect(screen.queryAllByTestId('vote-row')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent(votesHook.VOTES_TEXT.noMatches);
    await user.click(screen.getByRole('button', { name: 'Map every vote' }));
    await waitFor(() => expect(senateDetails().length).toBeGreaterThan(0));
  });
});

describe('VotesView: a list that failed', () => {
  test('each notice can try again, and focus moves to the count line', async () => {
    const user = userEvent.setup();
    const refresh = jest.fn();
    show({ errors: ['Senate roll calls: down'], page: [], items: [], sorted: [], countLine: '', refresh });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveFocus();
  });
});
