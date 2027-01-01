import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import type { CollectionKey } from '@congress/core/browse/keys';
import { currentCongress } from '@congress/core/format';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import * as collectionHooks from '@congress/core/browse/collection';
import { HUB } from '@congress/core/browse/collection';
import type { RowConfig } from '@congress/core/browse/rows';
import { CollectionView, HubView } from './BrowseViews';
import { COLLECTION_VIZ, COLLECTIONS } from './collections';
import { ItemList, MemberCards } from './common';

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
    expect(Object.keys(real.COLLECTION_VIZ).sort()).toEqual(['daily-record', 'meetings', 'nominations']);
  });
});

describe('HubView', () => {
  let stub: FetchStub;
  afterEach(() => stub?.restore());
  const links = HUB.flatMap((s) => s.links);
  const counting = (count: number) => ({ body: { pagination: { count } } });
  const frames = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const linkNames = () => screen.getAllByRole('link').map((l) => [l.getAttribute('aria-label'), l.getAttribute('href')]);

  test('a frame for each section and a link to each list; then the counts, six digits and all', async () => {
    stub = stubFetch({ 're:^/api/cg/': counting(123456), [`/api/cg/amendment/${currentCongress()}`]: counting(7308) });
    renderWithStore(<HubView />);
    expect(screen.getByRole('heading', { level: 1, name: 'All collections' })).toBeInTheDocument();
    expect(screen.getByText('Everything on this site, by section.')).toBeInTheDocument();
    expect(frames()).toEqual(HUB.map((s) => s.name));
    expect(linkNames()).toHaveLength(22);
    expect(linkNames().map(([, href]) => href)).toEqual(links.map((l) => l.href));
    expect(await screen.findByRole('link', { name: 'Amendments, 7,308' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Congresses, 123,456' })).toBeInTheDocument();
    // The vote lists aren't counted.
    expect(screen.getByRole('link', { name: 'All roll calls' })).toBeInTheDocument();
  });

  test('a count that fails is left out, and only that one', async () => {
    stub = stubFetch({ 're:^/api/cg/': counting(5), [`/api/cg/amendment/${currentCongress()}`]: { status: 500, body: { error: 'x' } } });
    renderWithStore(<HubView />);
    expect(await screen.findByRole('link', { name: 'Congresses, 5' })).toBeInTheDocument();
    const amendments = screen.getByRole('link', { name: 'Amendments' });
    expect(amendments).toHaveTextContent(/^Amendments 000,000$/);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('the demo key asks for nothing and says nothing', () => {
    stub = stubFetch({});
    renderWithStore(<HubView />, { config: { demoKey: true } });
    expect(linkNames().map(([name]) => name)).toEqual(links.map((l) => l.title));
    expect(stub.calls).toEqual([]);
  });
});

type Item = { id: number; t?: string };
const cfg: RowConfig<Item, { d: string }> = {
  row: (i, d) => ({ href: `/x/${i.id}`, num: `N${i.id}`, title: i.t ?? d?.d ?? null, fallback: i.t ? null : 'fb', meta: i.id === 1 ? 'plain meta' : [[{ bold: 'Bold' }, ' then text'], ['second line']], side: [{ label: 'Law', tone: 'law' }, { label: '' }] }),
  enrich: (i) => (i.id === 3 ? async () => ({ d: 'detail' }) : null),
  keyOf: (i) => String(i.id),
};

describe('ItemList', () => {
  const plain: RowConfig<Item, { d: string }> = { ...cfg, row: (i, d) => ({ href: `/x/${i.id}`, num: `N${i.id}`, title: i.t ?? d?.d, line: 'who or where', status: 'Reported', date: 'Dec 11' }) };

  test('a record list: number, title, line, status and date, and only the title is a link', () => {
    renderWithStore(<ItemList items={[{ id: 1, t: 'One' }, { id: 2, t: 'Two' }]} cfg={plain} details={new Map()} />);
    const rows = screen.getAllByTestId('collection-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('N1Onewho or whereReported, Dec 11');
    expect(screen.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['One', '/x/1'],
      ['Two', '/x/2'],
    ]);
  });

  test('a row waiting for its detail says so under its number; then it shows the detail', () => {
    const { rerender } = renderWithStore(<ItemList items={[{ id: 3 }]} cfg={plain} details={new Map()} />);
    expect(screen.getByTestId('collection-row')).toHaveTextContent('N3N3Loading details');
    rerender(<ItemList items={[{ id: 3 }]} cfg={plain} details={new Map([['3', { d: 'detail' }]])} />);
    expect(screen.getByRole('link', { name: 'detail' })).toBeInTheDocument();
  });

  test('a row with no title is Untitled; no items says so', () => {
    const bare: RowConfig<Item, { d: string }> = { row: () => ({ title: null, fallback: null }) };
    const { rerender } = renderWithStore(<ItemList items={[{ id: 5 }]} cfg={bare} details={new Map()} />);
    expect(screen.getByTestId('collection-row')).toHaveTextContent('Untitled');
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<ItemList items={[]} cfg={plain} details={new Map()} empty="Empty list." />);
    expect(screen.getByText('Empty list.')).toBeInTheDocument();
    rerender(<ItemList items={[]} cfg={plain} details={new Map()} />);
    expect(screen.getByText('Nothing found.')).toBeInTheDocument();
  });
});

describe('MemberCards', () => {
  test('cards with district, join and withdrawal dates; empty list', () => {
    const { rerender } = renderWithStore(
      <MemberCards
        list={[
          { bioguideId: 'A1', fullName: 'Rep. Alpha [D-OR-3]', state: 'OR', district: 3, party: 'D', sponsorshipDate: '2025-01-03' },
          { bioguideId: 'B1', firstName: 'Bea', lastName: 'Beta', state: 'TX', party: 'R', sponsorshipWithdrawnDate: '2025-02-03' },
          { bioguideId: 'C1', fullName: 'Gamma' },
          { bioguideId: 'D1', fullName: 'Delta', state: 'ZZ' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: /Rep. Alpha/ })).toHaveAttribute('href', '/member/A1');
    expect(screen.getByText('Oregon, district 3 · joined Jan 3, 2025')).toBeInTheDocument();
    expect(screen.getByText('Democrat')).toBeInTheDocument();
    expect(screen.queryByText('Independent')).toBeNull();
    expect(screen.getByText(/withdrew/)).toBeInTheDocument();
    expect(screen.getByText('ZZ')).toBeInTheDocument();
    // half a name is a name; none is left out
    rerender(<MemberCards list={[{ bioguideId: 'E1', lastName: 'Echo' }, { bioguideId: 'F1', party: 'D', state: 'OR' }]} />);
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/member/E1']);
    expect(screen.queryByText(/undefined/)).toBeNull();
    rerender(<MemberCards />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('CollectionView', () => {
  const col = (over = {}) => ({
    title: 'House Votes',
    blurb: 'blurb',
    site: 'https://www.congress.gov/x',
    note: 'A footnote.',
    minCongress: 118,
    sub: { name: 'Session', param: 'session', options: [['', 'All'], ['1', 'First'], ['2', 'Second']] },
    ...over,
  });
  const record = { key: '1', number: 'N1', title: 'One', href: '/x/1', testID: 'collection-row' };
  const view = (over = {}) => ({
    col: col(),
    congress: 119,
    sub: '',
    q: { loading: false, error: undefined, data: {} },
    items: [{ id: 1 }],
    pageDetails: new Map(),
    records: [record],
    countLine: 'Showing 1 of 120 roll calls',
    stale: false,
    subset: null,
    showItems: jest.fn(),
    clearSignal: 0,
    clearSubset: jest.fn(),
    refresh: jest.fn(),
    filter: '',
    setFilter: jest.fn(),
    empty: 'None.',
    previous: null,
    clamped: false,
    pickSub: jest.fn(),
    paged: true,
    offset: 0,
    size: 50,
    total: 120,
    listTotal: 120,
    pageHref: (o: number) => `/browse/house-votes?offset=${o}`,
    ...over,
  });
  const show = (v: object, key: CollectionKey = 'house-votes') => {
    useView.mockReturnValue(v as never);
    return renderWithStore(<CollectionView colKey={key} params={{}} />);
  };
  const countLine = () => screen.getAllByRole('status').find((e) => e.tagName === 'P')!;

  test('the opening, radio sub-filter, charts, filter, count line, rows and pager', async () => {
    const user = userEvent.setup();
    const v = view();
    show(v);
    expect(screen.getByRole('heading', { level: 1, name: 'House Votes' })).toBeInTheDocument();
    expect(screen.getByText('blurb')).toBeInTheDocument();
    expect(screen.getByText('the chart')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'First' }));
    expect(v.pickSub).toHaveBeenCalledWith('1', { scroll: false });
    await user.type(screen.getByRole('searchbox', { name: 'Filter this page' }), 'a');
    expect(v.setFilter).toHaveBeenCalledWith('a');
    await user.click(screen.getByRole('button', { name: 'Show charts' }));
    expect(screen.getByRole('button', { name: 'Hide charts' })).toBeInTheDocument();
    expect(countLine()).toHaveTextContent('Showing 1 of 120 roll calls');
    expect(screen.getByRole('link', { name: 'One' })).toHaveAttribute('href', '/x/1');
    expect(screen.getByText('A footnote.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open this list on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/x');
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/browse/house-votes?offset=50');
  });

  test('the filter has a "Clear", and nothing matching draws no empty message of its own', async () => {
    const user = userEvent.setup();
    const v = view({ filter: 'zzz', records: [], countLine: 'Nothing on this page matches. Try a shorter word.' });
    show(v);
    expect(screen.queryByText('None.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(v.setFilter).toHaveBeenCalledWith('');
  });

  test('a select sub-filter, the clamped notice, no chart for this key, no site or note', async () => {
    const user = userEvent.setup();
    const options = [['', 'All types'], ['a', 'One'], ['b', 'Two'], ['c', 'Three'], ['d', 'Four']];
    const v = view({ clamped: true, paged: false, col: col({ site: undefined, note: undefined, sub: { name: 'Type', param: 'type', options } }) });
    show(v, 'amendments');
    expect(screen.getByText(/congress.gov has house votes from the 118th Congress on/)).toBeInTheDocument();
    expect(screen.queryByText('the chart')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open this list on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/');
    await user.click(screen.getByRole('button', { name: /Type/ }));
    await user.click(await screen.findByRole('option', { name: 'Two' }));
    expect(v.pickSub).toHaveBeenCalledWith('b', { scroll: false });
  });

  test('a chart subset has a way back', async () => {
    const user = userEvent.setup();
    const v = view({ col: col({ sub: undefined }), subset: { note: 'Showing 3 picked.' }, countLine: 'Showing 3 picked.' });
    show(v);
    expect(countLine()).toHaveTextContent('Showing 3 picked.');
    await user.click(screen.getByRole('button', { name: 'Show this page instead' }));
    expect(v.clearSubset).toHaveBeenCalled();
    expect(countLine()).toHaveFocus();
  });

  test('loading, the page before kept while the next loads, and a failure that can be tried again', async () => {
    const user = userEvent.setup();
    const { rerender } = show(view({ q: { loading: true }, records: [], countLine: '', items: [] }));
    // on the count line, which is announced, and under the rows, which aren't
    expect(screen.getByRole('status')).toHaveTextContent('Loading house votes');
    expect(screen.getAllByText('Loading house votes')).toHaveLength(2);
    expect(screen.getByRole('status')).toBe(countLine());
    expect(document.title).toBe('House roll-call votes | Congress');
    useView.mockReturnValue(view({ q: { loading: true }, stale: true }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.queryByText('Loading house votes')).toBeNull();
    expect(screen.getByRole('link', { name: 'One' }).closest('[aria-busy="true"]')).not.toBeNull();
    useView.mockReturnValue(view({ q: { loading: true }, stale: true, records: [] }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    // the count line has its own words here, so the rows' label says it
    expect(screen.getByText('Loading house votes')).toHaveAttribute('role', 'status');
    const v = view({ q: { loading: false, error: new Error('list failed') }, records: [], countLine: '', items: [] });
    useView.mockReturnValue(v as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('list failed');
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(v.refresh).toHaveBeenCalled();
  });

  test('an empty list, and one of a Congress just begun', () => {
    const { rerender } = show(view({ records: [], countLine: '', items: [], paged: false }));
    expect(screen.getByText('None.', { selector: ':not([role=status])' })).toBeInTheDocument();
    // said as well as shown
    expect(countLine()).toHaveTextContent('None.');
    useView.mockReturnValue(view({ records: [], countLine: '', empty: 'None yet.', previous: { label: 'See the 119th Congress', href: '/browse/nominations?congress=119' } }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.getByText('None yet.', { selector: ':not([role=status])' })).toBeInTheDocument();
    expect(countLine()).toHaveTextContent('None yet.');
    expect(screen.getByRole('link', { name: 'See the 119th Congress' })).toHaveAttribute('href', '/browse/nominations?congress=119');
  });

  test('goes to the count line when the link pressed is gone', () => {
    const { rerender } = show(view({ offset: 0 }));
    useView.mockReturnValue(view({ offset: 20 }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(countLine()).toHaveFocus();
  });

  test('stays where it is otherwise', () => {
    const { rerender } = show(view({ offset: 0 }));
    screen.getByRole('searchbox').focus();
    useView.mockReturnValue(view({ offset: 20 }) as never);
    rerender(<CollectionView colKey="house-votes" params={{}} />);
    expect(screen.getByRole('searchbox')).toHaveFocus();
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

  test('sits after the filter and starts at the collection\u2019s first Congress', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { navigator } = renderWithStore(<CollectionView colKey="treaties" params={{}} />);
    const picker = screen.getByRole('button', { name: /Congress$/ });
    expect(screen.getByRole('searchbox').compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  test.each(['daily-record', 'bound-record', 'crs', 'requirements', 'congresses'] as const)('%s has no picker', (key) => {
    renderWithStore(<CollectionView colKey={key} params={{}} />);
    expect(screen.queryByRole('button', { name: /Congress$/ })).toBeNull();
  });
});

describe('CollectionView: the pages with their own layouts', () => {
  const real = jest.requireActual<typeof collectionHooks>('@congress/core/browse/collection').useCollectionView;
  const C = currentCongress();
  let stub: FetchStub;
  beforeEach(() => {
    useView.mockImplementation(real);
  });
  afterEach(() => stub.restore());

  const headings = () => screen.queryAllByRole('heading').map((h) => [h.tagName, h.textContent]);
  const committee = (systemCode: string, name: string, chamber: string, committeeTypeCode = 'Standing', parent?: string) => ({
    systemCode,
    name,
    chamber,
    committeeTypeCode,
    ...(parent ? { parent: { systemCode: parent, name: 'Agriculture Committee' } } : {}),
  });

  test('committees: a column for each chamber, subcommittees under their parent, no count', async () => {
    const user = userEvent.setup();
    const committees = [
      committee('hsag', 'Agriculture Committee', 'House'),
      committee('hsag15', 'Forestry Subcommittee', 'House', 'Subcommittee', 'hsag'),
      committee('ssju', 'Judiciary Committee', 'Senate'),
    ];
    stub = stubFetch({ [`/api/cg/committee/${C}`]: { body: { committees, pagination: { count: 3 } } } });
    renderWithStore(<CollectionView colKey="committees" params={{}} />);
    const parent = await screen.findByRole('link', { name: 'Agriculture' });
    expect(parent).toHaveAttribute('href', '/committee/house/hsag');
    expect(within(parent.closest('li')!).getByRole('link', { name: 'Forestry Subcommittee' })).toBeInTheDocument();
    expect(headings()).toEqual([['H1', 'Committees'], ['H2', 'House'], ['H2', 'Senate']]);
    expect(screen.queryByText(/Showing/)).toBeNull();
    expect(screen.queryByText(/Subcommittee of/)).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
    // Filtering leaves no empty column, and a subcommittee on its own says whose it is.
    await user.type(screen.getByRole('searchbox', { name: 'Filter this page' }), 'forestry');
    expect(headings()).toEqual([['H1', 'Committees'], ['H2', 'House']]);
    expect(screen.getByText('Subcommittee of Agriculture')).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(headings()).toEqual([['H1', 'Committees']]);
  });

  test('meetings: loading rows until the records are in, then a heading for each day', async () => {
    const user = userEvent.setup();
    const list = ['1', '2', '3'].map((eventId) => ({ congress: C, chamber: 'House', eventId }));
    const record = (title: string, date?: string) => ({ body: { committeeMeeting: { title, date, type: 'Hearing', committees: [{ name: 'House Ethics Committee' }] } } });
    stub = stubFetch({
      [`/api/cg/committee-meeting/${C}`]: { body: { committeeMeetings: list, pagination: { count: 40 } } },
      [`/api/cg/committee-meeting/${C}/house/1`]: record('Late', '2025-12-24T01:00:00Z'),
      [`/api/cg/committee-meeting/${C}/house/2`]: record('Undated'),
      [`/api/cg/committee-meeting/${C}/house/3`]: record('Early', '2025-12-23T14:00:00Z'),
    });
    const release = stub.hold(`/api/cg/committee-meeting/${C}/house/1`);
    renderWithStore(<CollectionView colKey="meetings" params={{}} />);
    await screen.findByText('Showing 3 of 40 meetings');
    expect(screen.getByText('Loading committee meetings')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'Late' })).toHaveAttribute('href', `/committee-meeting/${C}/house/1`);
    expect(headings()).toEqual([['H1', 'Committee meetings'], ['H2', 'Tuesday, Dec 23, 2025'], ['H2', 'Date not set']]);
    const rows = screen.getAllByTestId('collection-row').map((r) => r.textContent);
    expect(rows).toEqual(['9:00\u00a0a.m.EarlyHouse EthicsHearing', '8:00\u00a0p.m.LateHouse EthicsHearing', 'UndatedHouse EthicsHearing']);
    await user.type(screen.getByRole('searchbox'), 'undated');
    expect(headings()).toEqual([['H1', 'Committee meetings'], ['H2', 'Date not set']]);
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(headings()).toEqual([['H1', 'Committee meetings']]);
  });

  test('daily record: the chart on page two counts earlier issues', async () => {
    stub = stubFetch({
      '/api/cg/daily-congressional-record': { body: { dailyCongressionalRecord: [{ volumeNumber: 170, issueNumber: 1 }], pagination: { count: 60 } } },
      '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03', volumeNumber: 170, issueNumber: 1 } } },
    });
    // the page's own chart, which the file otherwise swaps out
    COLLECTION_VIZ['daily-record'] = jest.requireActual<typeof import('./collections')>('./collections').COLLECTION_VIZ['daily-record']!;
    renderWithStore(<CollectionView colKey="daily-record" params={{ offset: '50' }} />);
    expect(await screen.findByRole('heading', { name: 'Pages in 1 earlier issue' })).toBeInTheDocument();
    delete COLLECTION_VIZ['daily-record'];
  });

  test('bill summaries: title, summary, then number, date and stage', async () => {
    const summaries = [{ bill: { congress: C, type: 'HR', number: '1', title: 'A bill' }, text: '<p>Does a thing.</p>', actionDesc: 'Introduced in House', actionDate: '2025-01-03', versionCode: '00' }];
    stub = stubFetch({ [`/api/cg/summaries/${C}`]: { body: { summaries, pagination: { count: 1 } } } });
    renderWithStore(<CollectionView colKey="summaries" params={{}} />);
    const link = await screen.findByRole('link', { name: 'A bill' });
    expect(link).toHaveAttribute('href', `/bill/${C}/hr/1`);
    expect(link.closest('li')).toHaveTextContent('A billDoes a thing.H.R. 1, Jan 3, 2025Introduced in House');
    expect(headings()).toEqual([['H1', 'Bill summaries']]);
    expect(screen.getByText('Showing 1 of 1 summary')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.queryByTestId('collection-row')).toBeNull();
  });

  test('Congresses open with twenty, then all; Daily Record and Nominations head their lists', async () => {
    const user = userEvent.setup();
    const congresses = Array.from({ length: 21 }, (_, i) => ({ name: `${C - i}th Congress`, url: `/congress/${C - i}` }));
    stub = stubFetch({ '/api/cg/congress': { body: { congresses, pagination: { count: 21 } } } });
    const { unmount } = await renderWithStore(<CollectionView colKey="congresses" params={{}} />);
    await user.click(await screen.findByRole('button', { name: 'Show all 21' }));
    expect(screen.getAllByTestId('collection-row')).toHaveLength(21);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 21 of 21 Congresses');
    expect(screen.getByRole('status')).toHaveFocus();
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    unmount();
    await renderWithStore(<CollectionView colKey="daily-record" params={{}} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Issues' })).toBeInTheDocument();
  });

  test('Congresses: found by number or year, the current one marked, no count', async () => {
    const user = userEvent.setup();
    const congresses = [C, C - 1].map((n) => ({
      name: `${n}th Congress`,
      startYear: String(1789 + (n - 1) * 2),
      endYear: String(1790 + (n - 1) * 2),
      url: `https://api.congress.gov/v3/congress/${n}`,
      sessions: [{ number: 1, type: 'R', startDate: '1999-01-01' }],
    }));
    stub = stubFetch({ '/api/cg/congress': { body: { congresses: [...congresses, { name: 'Unnumbered' }], pagination: { count: 3 } } } });
    renderWithStore(<CollectionView colKey="congresses" params={{}} />);
    const current = await screen.findByRole('link', { name: `${C}th Congress` });
    expect(current).toHaveAttribute('href', `/?congress=${C}`);
    expect(current.closest('li')).toHaveTextContent('One regular sessionCurrent');
    expect(screen.queryByRole('link', { name: 'Unnumbered' })).toBeNull();
    expect(screen.getByText('Showing 3 of 3 Congresses')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    const box = screen.getByRole('searchbox', { name: 'Number or year' });
    // A session's date is not one of the Congress's years.
    await user.type(box, '1999');
    expect(screen.queryAllByTestId('collection-row')).toHaveLength(0);
    await user.clear(box);
    await user.type(box, congresses[1]!.endYear);
    expect(screen.getAllByTestId('collection-row')).toHaveLength(1);
  });
});
