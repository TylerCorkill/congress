import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import * as detailHooks from '@congress/core/browse/details';
import type { RowConfig } from '@congress/core/browse/rows';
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
    rerender(
      <Main q={{ isLoading: false, data: 5 }} msg="m" notFound="Nope">
        {(d) => <p>got {d}</p>}
      </Main>,
    );
    expect(screen.getByText('got 5')).toBeInTheDocument();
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
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    rerender(<PanelState state={{ loading: false, error: 'oops' }}>{() => 'ready'}</PanelState>);
    expect(screen.getByText(/oops/)).toBeInTheDocument();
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
    expect(screen.getByText('Floor · Judiciary · Senate')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  test('empty, loading and a custom title', () => {
    const { rerender } = renderWithStore(<ActionsPanel state={{ data: null, loading: false }} congress={119} title="History" />);
    expect(screen.getByText('History')).toBeInTheDocument();
    expect(screen.getByText('No actions recorded.')).toBeInTheDocument();
    rerender(<ActionsPanel state={{ loading: true }} congress={119} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

const ref = { chamber: 'Senate' as const, congress: 119, session: 1, roll: 7, label: 'On the nomination', url: 'https://www.senate.gov/x' };
const cited = (over = {}) =>
  ({
    skip: false,
    data: rollCall(),
    error: undefined,
    isLoading: false,
    tally: { all: { Yes: 52, No: 48 } },
    bar: [
      { k: 'a', n: 2, party: 'D', faint: false, label: 'Dem 2' },
      { k: 'b', n: 1, party: null, faint: true, label: 'Nay 1' },
    ],
    total: 3,
    href: '/vote/senate/119/1/7',
    title: 'Roll 7',
    failure: 'Could not load it.',
    ...over,
  }) as unknown as ReturnType<typeof detailHooks.useCitedRollCall>;

describe('RollCallsPanel', () => {
  test('renders nothing without refs, a loader while loading', () => {
    const { container, rerender } = renderWithStore(<RollCallsPanel title="Votes" refs={[]} loading={false} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<RollCallsPanel title="Votes" refs={[]} loading />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  test('a cited roll call shows tally and bar and expands member votes', async () => {
    const user = userEvent.setup();
    useCited.mockReturnValue(cited());
    renderWithStore(<RollCallsPanel title="Votes" refs={[ref]} loading={false} note="a note" />);
    expect(screen.getByRole('link', { name: 'Roll 7' })).toHaveAttribute('href', '/vote/senate/119/1/7');
    expect(screen.getByText('52 Yea')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Dem 2, Nay 1' })).toBeInTheDocument();
    expect(screen.getByText('On the nomination')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'How each member voted' }));
    await user.click(screen.getByRole('button', { name: 'Hide how each member voted' }));
    expect(screen.getByRole('button', { name: 'How each member voted' })).toBeInTheDocument();
  });

  test('demo key, loading, and failure with and without an official link', () => {
    useCited.mockReturnValue(cited({ skip: true, tally: null }));
    const { rerender } = renderWithStore(<RollCallsPanel title="Votes" refs={[{ ...ref, label: undefined }]} loading={false} />);
    expect(screen.getByText('The tally needs a congress.gov API key.')).toBeInTheDocument();
    useCited.mockReturnValue(cited({ skip: false, isLoading: true, data: undefined }));
    rerender(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.getByText('Loading the roll call…')).toBeInTheDocument();
    useCited.mockReturnValue(cited({ data: undefined, error: 'x' }));
    rerender(<RollCallsPanel title="Votes" refs={[ref]} loading={false} />);
    expect(screen.getByRole('link', { name: 'Open the official roll call ↗' })).toBeInTheDocument();
    rerender(<RollCallsPanel title="Votes" refs={[{ ...ref, url: 'javascript:x' }]} loading={false} />);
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
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    useSub.mockReturnValue(sub({ q: { loading: false, error: 'dead' } }));
    rerender(<SubList {...props} />);
    expect(screen.getByText(/dead/)).toBeInTheDocument();
    useSub.mockReturnValue(sub());
    rerender(<SubList {...props} />);
    expect(screen.getByText('Item 1')).toBeInTheDocument();
    useSub.mockReturnValue(sub({ paged: true, total: 120, pagerLabels: ['Newer', 'Older'] }));
    rerender(<SubList {...props} oldestFirst />);
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
  });
});
