import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import { currentCongress } from '@congress/core/format';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import * as collectionHooks from '@congress/core/browse/collection';
import type { RowConfig } from '@congress/core/browse/rows';
import { CollectionView, HubView } from './BrowseViews';
import { COLLECTION_VIZ, COLLECTIONS } from './collections';
import { ItemList, MeetingStatusPill, MemberCards, ROW_COLS } from './common';

jest.mock('@congress/core/browse/collection', () => ({ ...jest.requireActual<object>('@congress/core/browse/collection'), useCollectionView: jest.fn() }));
jest.mock('./collections', () => ({
  ...jest.requireActual<object>('./collections'),
  COLLECTION_VIZ: { 'house-votes': () => <p>the chart</p> },
}));
const useView = jest.mocked(collectionHooks.useCollectionView);
beforeEach(() => {
  useView.mockReset();
});

describe('collections', () => {
  test('the registry is re-exported and has a chart for each charted key', () => {
    expect(Object.keys(COLLECTIONS).length).toBeGreaterThan(0);
    expect(Object.keys(COLLECTION_VIZ)).toContain('house-votes');
  });

  test('the real registry has the four charts', () => {
    const real = jest.requireActual<typeof import('./collections')>('./collections');
    expect(Object.keys(real.COLLECTION_VIZ).sort()).toEqual(['daily-record', 'house-votes', 'meetings', 'nominations']);
  });
});

describe('HubView', () => {
  test('one card per section with links to its tabs', () => {
    renderWithStore(<HubView />);
    expect(screen.getByRole('heading', { name: 'All collections' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(6);
    expect(screen.getAllByRole('link').length).toBeGreaterThan(6);
  });
});

type Item = { id: number; t?: string };
const cfg: RowConfig<Item, { d: string }> = {
  row: (i, d) => ({ href: `/x/${i.id}`, num: `N${i.id}`, title: i.t ?? d?.d ?? null, fallback: i.t ? null : 'fb', meta: i.id === 1 ? 'plain meta' : [[{ bold: 'Bold' }, ' then text'], ['second line']], side: [{ label: 'Law', tone: 'law' }, { label: '' }] }),
  enrich: (i) => (i.id === 3 ? async () => ({ d: 'detail' }) : null),
  keyOf: (i) => String(i.id),
};

describe('ItemList', () => {
  const col = { ...cfg };
  test('rows with number, title, meta runs and side tags; with the column head', () => {
    renderWithStore(<ItemList items={[{ id: 1, t: 'One' }, { id: 2, t: 'Two' }]} cfg={col} details={new Map()} head={['Number', 'Title', 'Status']} banner={<span>a banner</span>} />);
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('plain meta')).toBeInTheDocument();
    expect(screen.getByText('Bold')).toBeInTheDocument();
    expect(screen.getByText('a banner')).toBeInTheDocument();
    expect(screen.getAllByText('Law').length).toBeGreaterThan(0);
    expect(ROW_COLS).toMatch(/grid-cols/);
  });

  test('without a head the rows sit in a box; untitled rows, loading rows, filters and empties', () => {
    const noSide: RowConfig<Item, { d: string }> = { row: (i) => ({ href: '/y', num: `N${i.id}`, title: null, fallback: null, meta: null }) };
    const { rerender } = renderWithStore(<ItemList items={[{ id: 5 }]} cfg={noSide} details={new Map()} />);
    expect(screen.getByText('Untitled')).toBeInTheDocument();
    rerender(<ItemList items={[{ id: 3 }]} cfg={{ ...cfg, row: () => ({ num: 'N3', title: null }) }} details={new Map()} />);
    expect(screen.queryByText('Untitled')).toBeNull();
    rerender(<ItemList items={[{ id: 1, t: 'One' }]} cfg={col} details={new Map()} filter="zzz" />);
    expect(screen.getByText('Nothing on this page matches.')).toBeInTheDocument();
    rerender(<ItemList items={[]} cfg={col} details={new Map()} empty="Empty list." />);
    expect(screen.getByText('Empty list.')).toBeInTheDocument();
    rerender(<ItemList items={[]} cfg={col} details={new Map()} />);
    expect(screen.getByText('Nothing found.')).toBeInTheDocument();
  });

  test('a row with a loaded detail and a row with no side tags', () => {
    const noTags: RowConfig<Item, { d: string }> = { ...cfg, row: (i, d) => ({ href: '/z', num: 'N3', title: d?.d, side: [] }) };
    renderWithStore(<ItemList items={[{ id: 3 }]} cfg={noTags} details={new Map([['3', { d: 'detail' }]])} />);
    expect(screen.getByText('detail')).toBeInTheDocument();
  });
});

describe('MemberCards and MeetingStatusPill', () => {
  test('cards with district, join and withdrawal dates; empty list', () => {
    const { rerender } = renderWithStore(
      <MemberCards
        list={[
          { bioguideId: 'A1', fullName: 'Rep. Alpha [D-OR-3]', state: 'OR', district: 3, party: 'D', sponsorshipDate: '2025-01-03' },
          { bioguideId: 'B1', firstName: 'Bea', lastName: 'Beta', state: 'TX', party: 'R', sponsorshipWithdrawnDate: '2025-02-03' },
          { bioguideId: 'C1', fullName: 'Gamma' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: /Rep. Alpha/ })).toHaveAttribute('href', '/member/A1');
    expect(screen.getByText(/OR-3/)).toBeInTheDocument();
    expect(screen.getByText(/withdrew/)).toBeInTheDocument();
    rerender(<MemberCards />);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<MeetingStatusPill s="Cancelled" />);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });
});

describe('CollectionView', () => {
  const col = (over = {}) => ({
    title: 'House Votes',
    blurb: 'blurb',
    head: ['Roll', 'Vote', 'Result'] as [string, string, string],
    site: 'https://www.congress.gov/x',
    note: 'A footnote.',
    minCongress: 118,
    sub: { name: 'Session', param: 'session', options: [['', 'All'], ['1', 'First'], ['2', 'Second']] },
    row: cfg.row,
    enrich: undefined,
    keyOf: cfg.keyOf,
    ...over,
  });
  const view = (over = {}) => ({
    col: col(),
    congress: 119,
    sub: '',
    q: { loading: false, error: undefined, data: {} },
    items: [{ id: 1, t: 'One' }],
    shownItems: [{ id: 1, t: 'One' }],
    details: new Map(),
    pageDetails: new Map(),
    subset: null,
    showItems: jest.fn(),
    clearSignal: 0,
    clearSubset: jest.fn(),
    filter: '',
    setFilter: jest.fn(),
    eyebrow: 'Votes · 119th Congress',
    empty: 'None.',
    clamped: false,
    segmented: true,
    pickSub: jest.fn(),
    paged: true,
    offset: 0,
    size: 50,
    total: 120,
    pageHref: (o: number) => `/browse/house-votes?offset=${o}`,
    ...over,
  });
  const show = (v: object, key = 'house-votes') => {
    useView.mockReturnValue(v as never);
    return renderWithStore(<CollectionView colKey={key} params={{}} />);
  };

  test('segmented sub-filter, charts toggle, filter, rows and pagination', async () => {
    const user = userEvent.setup();
    const v = view();
    show(v);
    expect(screen.getByRole('heading', { name: 'House Votes' })).toBeInTheDocument();
    expect(screen.getByText('the chart')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'First' }));
    expect(v.pickSub).toHaveBeenCalledWith('1');
    await user.click(screen.getByRole('radio', { name: 'All' }));
    expect(v.pickSub).toHaveBeenCalledWith('');
    await user.type(screen.getByRole('searchbox', { name: 'Filter this page' }), 'a');
    expect(v.setFilter).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Show charts' }));
    expect(screen.getByRole('button', { name: 'Hide charts' })).toBeInTheDocument();
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('A footnote.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'congress.gov ↗' })).toHaveAttribute('href', 'https://www.congress.gov/x');
    expect(screen.getByRole('link', { name: 'Next' })).toBeInTheDocument();
  });

  test('a select sub-filter, the clamped notice, no chart for this key, no site or note', async () => {
    const user = userEvent.setup();
    const v = view({ segmented: false, clamped: true, paged: false, col: col({ site: undefined, note: undefined }) });
    show(v, 'bills');
    expect(screen.getByText(/congress.gov has house votes from the 118th Congress on/)).toBeInTheDocument();
    expect(screen.queryByText('the chart')).toBeNull();
    expect(screen.getByRole('link', { name: 'congress.gov ↗' })).toHaveAttribute('href', 'https://www.congress.gov/');
    await user.click(screen.getByRole('button', { name: /Session/ }));
    await user.click(await screen.findByRole('option', { name: 'Second' }));
    expect(v.pickSub).toHaveBeenCalledWith('2');
  });

  test('no sub-filter; a chart subset with a clear button; loading and error', async () => {
    const user = userEvent.setup();
    const v = view({ col: col({ sub: undefined }), subset: { note: 'Showing 3 picked.' }, q: { loading: false, error: undefined, data: undefined } });
    const { rerender } = show(v);
    expect(screen.getByText('Showing 3 picked.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show this page instead' }));
    expect(v.clearSubset).toHaveBeenCalled();
    useView.mockReturnValue(view({ q: { loading: true } }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.getByText('Loading house votes…')).toBeInTheDocument();
    useView.mockReturnValue(view({ q: { loading: false, error: 'list failed' } }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.getByText(/list failed/)).toBeInTheDocument();
  });
});

// The Congress picker's options are named "119th (2025–2027)".
const congressOption = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

describe('CollectionView: the Congress picker', () => {
  const real = jest.requireActual<typeof collectionHooks>('@congress/core/browse/collection').useCollectionView;
  let stub: FetchStub;
  beforeEach(() => {
    useView.mockImplementation(real);
    stub = stubFetch();
  });
  afterEach(() => stub.restore());

  test('comes first in the header controls and starts at the collection\u2019s first Congress', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { navigator } = renderWithStore(<CollectionView colKey="treaties" params={{}} />);
    const picker = screen.getByRole('button', { name: /Congress$/ });
    expect(picker.compareDocumentPosition(screen.getByRole('searchbox')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(picker);
    expect(screen.getAllByRole('option')).toHaveLength(now - 90 + 1);
    await user.click(congressOption(90));
    expect(navigator.push).toHaveBeenCalledWith('/?congress=90', { scroll: false });
  });

  test('asked for an earlier Congress, shows the one listed with the notice', () => {
    renderWithStore(<CollectionView colKey="nominations" params={{ congress: '95' }} />);
    expect(screen.getByRole('button', { name: /Congress$/ })).toHaveTextContent('100th');
    expect(screen.getByText(/from the 100th Congress on, so this shows the 100th/)).toBeInTheDocument();
  });

  test.each(['daily-record', 'bound-record', 'crs', 'requirements', 'congresses'])('%s has no picker', (key) => {
    renderWithStore(<CollectionView colKey={key} params={{}} />);
    expect(screen.queryByRole('button', { name: /Congress$/ })).toBeNull();
  });
});
