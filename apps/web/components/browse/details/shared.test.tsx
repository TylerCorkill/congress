import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, renderWithStore, screen, within } from '@congress/test-utils/render';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import * as detailHooks from '@congress/core/browse/details';
import type { RowConfig } from '@congress/core/browse/rows';
import { VoteBody } from '../../views/votes/parts';
import { ActionsPanel, ListPanel, Main, PanelState, RollCallsPanel, SubList } from './shared';

jest.mock('@congress/core/browse/details', () => ({
  ...jest.requireActual<object>('@congress/core/browse/details'),
  useCitedRollCall: jest.fn(),
  useSubList: jest.fn(),
}));
const useCited = jest.mocked(detailHooks.useCitedRollCall);
const useSub = jest.mocked(detailHooks.useSubList);
beforeEach(() => {
  useCited.mockReset();
  useSub.mockReset();
});

describe('Main', () => {
  test('loading, error, not found and the record', () => {
    const { rerender } = renderWithStore(
      <Main q={{ isLoading: true }} msg="Loading it…" notFound="Nope">
        {() => <p>done</p>}
      </Main>,
    );
    expect(screen.getByText('Loading it…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Record' })).toBeInTheDocument();
    rerender(
      <Main q={{ isLoading: true }} msg="Loading it…" notFound="Thing not found.">
        {() => <p>done</p>}
      </Main>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Thing' })).toBeInTheDocument();
    rerender(
      <Main q={{ isLoading: false }} title="Thing 7" msg="m" notFound="Nope">
        {() => <p>done</p>}
      </Main>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Thing 7' })).toBeInTheDocument();
    rerender(
      <Main q={{ isLoading: false, error: 'bad news' }} msg="m" notFound="Nope">
        {() => <p>done</p>}
      </Main>,
    );
    expect(screen.getByText(/bad news/)).toBeInTheDocument();
    rerender(
      <Main q={{ isLoading: false }} msg="m" notFound="Nope">
        {() => <p>done</p>}
      </Main>,
    );
    expect(screen.getByText('Nope')).toBeInTheDocument();
    const refetch = jest.fn();
    rerender(
      <Main q={{ isLoading: false, error: 'down', refetch }} msg="m" notFound="Nope">
        {() => <p>done</p>}
      </Main>,
    );
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(refetch).toHaveBeenCalled();
    rerender(
      <Main q={{ isLoading: false, data: 5 }} msg="m" notFound="Nope">
        {(d) => <p>got {d}</p>}
      </Main>,
    );
    expect(screen.getByText('got 5')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});

describe('ListPanel and PanelState', () => {
  test('a titled panel; a state that loads, fails or shows', () => {
    const { rerender } = renderWithStore(
      <ListPanel title="Things" aside="aside" id="x">
        body
      </ListPanel>,
    );
    expect(screen.getByText('Things')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
    rerender(<PanelState state={{ loading: true }}>{() => 'ready'}</PanelState>);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    rerender(<PanelState state={{ loading: false, error: 'oops' }}>{() => 'ready'}</PanelState>);
    expect(screen.getByRole('alert')).toHaveTextContent('oops');
    expect(screen.queryByRole('button')).toBeNull();
    const again = jest.fn();
    rerender(
      <PanelState state={{ loading: false, error: 'oops' }} onRetry={again}>
        {() => 'ready'}
      </PanelState>,
    );
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(again).toHaveBeenCalled();
    rerender(<PanelState state={{ loading: false }}>{() => 'ready'}</PanelState>);
    expect(screen.getByText('ready')).toBeInTheDocument();
  });
});

describe('ActionsPanel', () => {
  test('lists actions once each with time, kind and linked citations', () => {
    const a = { actionDate: '2025-01-03', actionTime: '12:34:56', text: 'Passed. See H.R. 12.', type: 'Floor', committee: { name: 'Judiciary' }, sourceSystem: { name: 'Senate' } };
    renderWithStore(<ActionsPanel state={{ data: [a, a, { actionDate: '2025-01-04', text: 'Plain' }], loading: false }} congress={119} />);
    expect(screen.getByText('Actions')).toBeInTheDocument();
    expect(screen.getByText(/12:34/)).toBeInTheDocument();
    expect(screen.getByText('12:34 · Floor · Judiciary · Senate')).toBeInTheDocument();
    expect(screen.getByText('2 actions')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 12' })).toHaveAttribute('href', '/bill/119/hr/12');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  test('empty, loading and a custom title', () => {
    const { rerender } = renderWithStore(<ActionsPanel state={{ data: null, loading: false }} congress={119} title="History" />);
    expect(screen.getByText('History')).toBeInTheDocument();
    expect(screen.getByText('No actions recorded.')).toBeInTheDocument();
    rerender(<ActionsPanel state={{ loading: true }} congress={119} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    rerender(<ActionsPanel state={{ data: [{ text: 'One' }], loading: false }} congress={119} />);
    expect(screen.getByText('1 action')).toBeInTheDocument();
  });
});

const ref = { chamber: 'Senate' as const, congress: 119, session: 1, roll: 7, label: 'On the nomination', url: 'https://www.senate.gov/x' };
const retry = jest.fn();
const cited = (over = {}) =>
  ({
    skip: false,
    data: rollCall(),
    error: undefined,
    isLoading: false,
    tally: { all: { Yes: 52, No: 48, Present: 0, 'Not Voting': 3 } },
    parties: [
      { party: 'D', yes: 0, no: 47, present: 0, nv: 1 },
      { party: 'R', yes: 50, no: 1, present: 0, nv: 2 },
    ],
    neither: '3 did not vote.',
    href: '/vote/senate/119/1/7',
    title: 'Roll 7',
    failure: 'Could not load it.',
    retry,
    ...over,
  }) as unknown as ReturnType<typeof detailHooks.useCitedRollCall>;

describe('RollCallsPanel', () => {
  test('renders nothing without refs, placeholder rows while loading', () => {
    const { container, rerender } = renderWithStore(<RollCallsPanel title="Votes" refs={[]} loading={false} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<RollCallsPanel title="Votes" refs={[]} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading the roll calls…');
  });

  test('a cited roll call shows Yes, No, their counts and the parties as text, and expands member votes', async () => {
    const user = userEvent.setup();
    useCited.mockReturnValue(cited());
    renderWithStore(<RollCallsPanel title="Votes" refs={[ref]} loading={false} note="a note" />);
    expect(screen.getByRole('link', { name: 'Roll 7' })).toHaveAttribute('href', '/vote/senate/119/1/7');
    expect(screen.getByText('52', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Yes', { selector: 'b' })).toBeInTheDocument();
    expect(screen.getByText('No', { selector: 'b' })).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Democratic')).toBeInTheDocument();
    expect(within(table).getByText('Republican')).toBeInTheDocument();
    expect(screen.getByText('Nomination Confirmed. 3 did not vote.')).toBeInTheDocument();
    expect(screen.getByText('On the nomination')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Official roll call ↗' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'How each member voted' }));
    expect(screen.getByRole('searchbox', { name: 'Find a member or state' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide how each member voted' }));
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  test('a vote with no yes or no, no label, result, source or parties', () => {
    useCited.mockReturnValue(
      cited({ data: rollCall({ result: '', question: 'Election of the Speaker', source: '' }), tally: { all: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 } }, parties: [], neither: '' }),
    );
    renderWithStore(<RollCallsPanel title="Votes" refs={[{ ...ref, label: undefined }]} loading={false} />);
    expect(screen.getByText('Election of the Speaker')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Yes')).toBeNull();
    expect(screen.queryByRole('link', { name: /Official/ })).toBeNull();
  });

  test('a quorum call keeps the party table for those present; a party that only sat out gets none', () => {
    const none = { all: { Yes: 0, No: 0, Present: 1, 'Not Voting': 0 } };
    useCited.mockReturnValue(cited({ tally: none, parties: [{ party: 'D', yes: 0, no: 0, present: 1, nv: 0 }] }));
    const { rerender } = renderWithStore(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    useCited.mockReturnValue(cited({ tally: none, parties: [{ party: 'D', yes: 0, no: 0, present: 0, nv: 1 }] }));
    rerender(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('demo key, loading, and a missing tally with its reason and a retry', async () => {
    const user = userEvent.setup();
    useCited.mockReturnValue(cited({ skip: true, tally: null, data: undefined }));
    const { rerender } = renderWithStore(<RollCallsPanel title="Votes" refs={[{ ...ref, label: undefined }]} loading={false} />);
    expect(screen.getByText('The tally needs a congress.gov API key.')).toBeInTheDocument();
    useCited.mockReturnValue(cited({ isLoading: true, data: undefined }));
    rerender(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.getByText('Loading the roll call…')).toBeInTheDocument();
    useCited.mockReturnValue(cited({ data: undefined, error: 'x' }));
    rerender(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load it.');
    expect(screen.getByRole('link', { name: 'Open the official roll call ↗' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    // No members read: the zeros are not a tally. No retry where it can't help.
    useCited.mockReturnValue(cited({ data: rollCall({ members: [] }), retry: undefined }));
    rerender(<RollCallsPanel title="Votes" refs={[{ ...ref, url: 'javascript:x' }]} loading={false} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load it.');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('link', { name: /official/ })).toBeNull();
  });
});

describe('SubList', () => {
  const cfg: RowConfig<{ n: number }> = { row: (i) => ({ num: `N${i.n}`, title: `Item ${i.n}`, href: `/x/${i.n}` }) };
  const sub = (over = {}) =>
    ({ q: { loading: false, error: undefined }, items: [{ n: 1 }], details: new Map(), total: 1, pageSize: 50, paged: false, pagerLabels: undefined, ...over }) as unknown as ReturnType<typeof detailHooks.useSubList>;
  const props = { fetchPage: async () => ({ items: [], total: 0 }), cfg, offset: 0, hrefFor: (o: number) => `/p?o=${o}`, deps: [], empty: 'None here' };

  test('loading, error, a list and a pager', () => {
    useSub.mockReturnValue(sub({ q: { loading: true } }));
    const { rerender } = renderWithStore(<SubList {...props} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    useSub.mockReturnValue(sub({ q: { loading: false, error: 'dead' } }));
    rerender(<SubList {...props} />);
    expect(screen.getByText(/dead/)).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Try again' }).click());
    expect(useSub).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: 1 }));
    useSub.mockReturnValue(sub());
    rerender(<SubList {...props} />);
    expect(screen.getByText('Item 1')).toBeInTheDocument();
    useSub.mockReturnValue(sub({ paged: true, total: 120, pagerLabels: ['Newer', 'Older'] }));
    rerender(<SubList {...props} oldestFirst />);
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
  });

  test('with `past`, nothing to show is a plain line: past the last row, or the empty words', () => {
    useSub.mockReturnValue(sub({ items: [], total: 30 }));
    const { rerender } = renderWithStore(<SubList {...props} offset={500} past="Past the end" />);
    expect(screen.getByText('Past the end')).toBeInTheDocument();
    expect(screen.queryByText('None here')).toBeNull();
    // the pager leads back, even from a list of a single page
    expect(screen.getByRole('link', { name: 'Previous page' })).toBeInTheDocument();
    useSub.mockReturnValue(sub({ items: [], total: 0 }));
    rerender(<SubList {...props} past="Past the end" />);
    expect(screen.getByText('None here')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('an oldest-first list of more than one page shows its newest records first, and pages older', async () => {
    useSub.mockImplementation(jest.requireActual<typeof detailHooks>('@congress/core/browse/details').useSubList);
    const all = Array.from({ length: 60 }, (_, i) => ({ n: i + 1 }));
    renderWithStore(<SubList {...props} oldestFirst fetchPage={async (_d, offset, limit) => ({ items: all.slice(offset, offset + limit), total: all.length })} />);
    expect(await screen.findByText('Item 60')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Item / })[0]).toHaveTextContent('Item 60');
    expect(screen.queryByText('Item 10')).toBeNull();
    expect(screen.getByRole('link', { name: 'Older' })).toHaveAttribute('href', '/p?o=50');
    expect(screen.queryByRole('link', { name: 'Newer' })).toBeNull();
  });
});

describe('Main after a refresh that failed', () => {
  test('keeps the record, says so and offers to try again', async () => {
    const refetch = jest.fn();
    renderWithStore(
      <Main q={{ isLoading: false, data: 'the record', error: { status: 500, data: { error: 'Upstream is down' } }, refetch }} msg="m" notFound="Nope">
        {(d) => <VoteBody>{d}</VoteBody>}
      </Main>,
    );
    expect(screen.getByText('the record')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t refresh');
    expect(screen.getByRole('alert')).toHaveTextContent('Upstream is down');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
