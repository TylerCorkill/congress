import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/render';
import type { VoteRow } from '@congress/core/votes';
import { currentCongress } from '@congress/core/format';
import * as votesHook from '@congress/core/views/votes';
import type { PartyLinePoint } from '@congress/core/views/votes';
import { VotesView } from './VotesView';

jest.mock('@congress/core/views/votes', () => ({ ...jest.requireActual<object>('@congress/core/views/votes'), useVotesView: jest.fn() }));
type VM = ReturnType<typeof votesHook.useVotesView>;
const useVotesView = jest.mocked(votesHook.useVotesView);

const senateRow = (over: Partial<VoteRow> = {}): VoteRow => ({ chamber: 'Senate', congress: 119, session: 1, roll: 5, date: '2025-03-04', question: 'On the Nomination', issue: 'PN 5', title: 'Jane Roe', result: 'Confirmed', yes: 60, no: 40, ...over });
const houseRow = (over: Partial<VoteRow> = {}): VoteRow => ({ chamber: 'House', congress: 119, session: 1, roll: 9, date: '2025-03-05', question: 'On Passage', issue: 'H.R. 1', leg: ['HR', '1'], title: '', result: 'Passed', yes: 220, no: 210, ...over });

const point = (row: VoteRow): PartyLinePoint => ({ row, d: 0.95, r: 0.1, passed: true, href: '/vote/senate/119/1/5', D: [40, 2], R: [3, 45] });

const vm = (over: Partial<VM> = {}): VM => {
  const rows = [senateRow(), houseRow()];
  return {
    chamber: '',
    congress: 119,
    session: 1,
    result: '',
    sort: '',
    offset: 0,
    pageSize: 25,
    demoKey: false,
    eyebrow: '119th Congress · 1st session',
    loading: false,
    errors: [],
    rows,
    mapTotal: rows.length,
    filtered: rows,
    sorted: rows,
    page: rows,
    houseDetails: new Map(),
    houseTotal: 1,
    houseLoaded: 1,
    pendingHouse: () => false,
    wantAll: false,
    loadAllHouse: jest.fn(),
    marginRows: rows,
    chambers: new Set(['Senate', 'House']),
    mapAll: false,
    mapEveryVote: jest.fn(),
    mapping: false,
    points: [point(rows[0])],
    setSession: jest.fn(),
    setResult: jest.fn(),
    setSort: jest.fn(),
    pageHref: (o: number) => `/votes?offset=${o}`,
    open: jest.fn(),
    openHref: jest.fn(),
    refresh: jest.fn(),
    refreshing: false,
    ...over,
  } as unknown as VM;
};
const show = (over: Partial<VM> = {}, config = { demoKey: false }) => {
  const model = vm(over);
  useVotesView.mockReturnValue(model);
  return { model, ...renderWithStore(<VotesView chamber="" congress={119} session={1} result="" sort="" offset={0} />, { config }) };
};
beforeEach(() => {
  useVotesView.mockReset();
});

describe('VotesView', () => {
  test('shows the table with questions, measures, results and tallies', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Roll-call votes' })).toBeInTheDocument();
    expect(screen.getByText('119th Congress · 1st session')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Senate roll call 5' })).toHaveAttribute('href', '/vote/senate/119/1/5');
    expect(screen.getByRole('link', { name: 'House roll call 9' })).toBeInTheDocument();
    expect(screen.getByText('On the Nomination')).toBeInTheDocument();
    expect(screen.getByText('PN 5 · Jane Roe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('60')).toBeInTheDocument();
  });

  test('loading shows no table', () => {
    show({ loading: true });
    expect(screen.getByText('Loading roll calls…')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('errors are shown and an empty page says what happened', () => {
    show({ errors: ['Senate list failed'], page: [], sorted: [], rows: [] });
    expect(screen.getByText('Senate list failed')).toBeInTheDocument();
    expect(screen.getByText('No roll calls loaded.')).toBeInTheDocument();
  });

  test('an empty page without errors says none match', () => {
    show({ page: [], sorted: [], rows: [] });
    expect(screen.getByText('No roll calls match.')).toBeInTheDocument();
  });

  test('rows without a question or a measure get a fallback; unknown tallies show a dash', () => {
    show({
      page: [
        houseRow({ question: '', kind: 'Yea-and-Nay', leg: undefined, issue: '', yes: undefined, no: undefined, roll: 11 }),
        houseRow({ question: '', kind: undefined, leg: undefined, issue: '', roll: 12 }),
        senateRow({ roll: 13, title: '', issue: 'S. 5' }),
        senateRow({ roll: 14, issue: 'PN 5', title: '', question: 'x' }),
        houseRow({ roll: 15, leg: ['HJRES', '2'], issue: 'H.J.Res. 2', title: 'A title', yes: 0, no: 0 }),
        senateRow({ roll: 16, issue: 'Quorum call', title: '', question: 'y' }),
      ],
    });
    expect(screen.getByText('Quorum call').closest('a')).toBe(null);
    expect(screen.getByText('Yea-and-Nay vote')).toBeInTheDocument();
    expect(screen.getByText('Roll-call vote')).toBeInTheDocument();
    expect(screen.getAllByText('–', { selector: 'span.text-small' }).length).toBeGreaterThan(1);
    expect(screen.getByText('H.J.Res. 2 · A title')).toBeInTheDocument();
  });

  test('a House row still waiting for its detail is a loading row', () => {
    show({ page: [houseRow({ question: '' })], pendingHouse: () => true });
    expect(screen.getByText('House 9')).toBeInTheDocument();
    expect(screen.getByText(/Loading details/)).toBeInTheDocument();
  });

  test('demo mode: tallies need a key and the charts say so', () => {
    show({ demoKey: true, page: [houseRow({ yes: undefined, no: undefined })], marginRows: [], points: [] }, { demoKey: true });
    expect(screen.getByTitle('House tallies need an API key')).toBeInTheDocument();
    expect(screen.getByText(/Charting House margins needs/)).toBeInTheDocument();
    expect(screen.getByText(/The party-line map needs/)).toBeInTheDocument();
  });

  test('the controls change the session, result and sort', async () => {
    const user = userEvent.setup();
    const { model } = show();
    await user.click(screen.getByRole('radio', { name: '2nd session' }));
    expect(model.setSession).toHaveBeenCalledWith('2');
    await user.click(screen.getByRole('button', { name: /Result/ }));
    await user.click(await screen.findByRole('option', { name: 'Failed or rejected' }));
    expect(model.setResult).toHaveBeenCalledWith('failed');
    await user.click(screen.getByRole('button', { name: /Sort/ }));
    await user.click(await screen.findByRole('option', { name: 'Closest margin' }));
    expect(model.setSort).toHaveBeenCalledWith('margin');
  });

  test('the margin chart opens a roll call; missing House tallies can be loaded', async () => {
    const user = userEvent.setup();
    const { model } = show({ houseTotal: 10, houseLoaded: 4 });
    fireEvent.click(screen.getAllByRole('img')[0].querySelector('[style*="cursor"]')!);
    expect(model.open).toHaveBeenCalledWith(expect.objectContaining({ roll: expect.any(Number) }));
    expect(screen.getByText(/6 House roll calls not charted yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load every House tally' }));
    expect(model.loadAllHouse).toHaveBeenCalled();
  });

  test('once everything is wanted there is no load button; no missing rows, no note', () => {
    show({ houseTotal: 10, houseLoaded: 4, wantAll: true });
    expect(screen.queryByRole('button', { name: 'Load every House tally' })).toBeNull();
  });

  test('an empty margin chart says nothing is loaded yet', () => {
    show({ marginRows: [] });
    expect(screen.getByText('No tallies loaded yet.')).toBeInTheDocument();
  });

  test('the party-line card maps, loads, and opens a vote', async () => {
    const user = userEvent.setup();
    const { model } = show();
    expect(screen.getByText('1 of 2 mapped')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('img')[1].querySelector('[style*="cursor"]')!);
    expect(model.openHref).toHaveBeenCalledWith('/vote/senate/119/1/5');
    await user.click(screen.getByRole('button', { name: 'Map every vote' }));
    expect(model.mapEveryVote).toHaveBeenCalled();
  });

  test('party-line states: mapping progress, an empty map before and after "map all"', () => {
    show({ mapAll: true, mapping: true, points: [] });
    expect(screen.getByText(/Loading each vote’s party totals/)).toBeInTheDocument();
    expect(screen.getByText('Mapping…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Map every vote' })).toBeNull();
  });

  test('mapAll finished: no progress note', () => {
    show({ mapAll: true, mapping: false });
    expect(screen.queryByText(/Loading each vote’s party totals/)).toBeNull();
  });

  test('an empty map before mapping invites it', () => {
    show({ points: [] });
    expect(screen.getByText('Map every vote to place each roll call by party.')).toBeInTheDocument();
  });

  test('the margin sort explains what is loading, or the demo-key limit', () => {
    const { unmount } = show({ sort: 'margin', houseTotal: 10, houseLoaded: 4 });
    expect(screen.getByText('Loading House tallies to sort by margin: 4 of 10.')).toBeInTheDocument();
    unmount();
    const second = show({ sort: 'margin', demoKey: true, houseTotal: 3, houseLoaded: 0 }, { demoKey: true });
    expect(screen.getByText(/House roll calls sort last/)).toBeInTheDocument();
    second.unmount();
    show({ sort: 'margin', houseTotal: 3, houseLoaded: 3 });
    expect(screen.queryByText(/sort by margin/)).toBeNull();
    expect(screen.queryByText(/sort last/)).toBeNull();
  });

  test('the margin sort in demo mode with no House votes says nothing', () => {
    show({ sort: 'margin', demoKey: true, houseTotal: 0 }, { demoKey: true });
    expect(screen.queryByText(/sort last/)).toBeNull();
  });
});

// The Congress picker's options are named "119th (2025–2027)".
const congressOption = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

describe('VotesView: the Congress picker', () => {
  test('is first in the header controls', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { navigator } = show({ congress: now });
    const picker = screen.getByRole('button', { name: /Congress$/ });
    expect(picker.compareDocumentPosition(screen.getByRole('radiogroup', { name: 'Session' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(picker);
    await user.click(congressOption(now - 1));
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
  });
});
