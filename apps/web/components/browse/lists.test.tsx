import { afterEach, describe, expect, test } from '@jest/globals';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import { currentCongress } from '@congress/core/format';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { CollectionView } from './BrowseViews';

// The list pages over real requests: what congress.gov can send that they have to stand up to.

const C = currentCongress();
let stub: FetchStub;
afterEach(() => stub?.restore());

const open = (key: string, query: Record<string, string> = {}) => {
  const r = parseCollectionRoute({ key }, query)!;
  renderWithStore(<CollectionView colKey={r.colKey} params={r.params} />);
};

describe('an offset past the end', () => {
  const amendments = { [`/api/cg/amendment/${C}`]: { body: { amendments: [], pagination: { count: 120 } } } };

  test('says there is nothing on this page, and leads back to the last one', async () => {
    stub = stubFetch(amendments);
    open('amendments', { offset: '1000' });
    expect(await screen.findByText('There is nothing on this page.')).toBeInTheDocument();
    expect(screen.queryByText(/No amendments found/)).not.toBeInTheDocument();
    const pages = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(pages).getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', '/browse/amendments?offset=100');
  });

  test.each([
    ['-20', '0'],
    ['1.5', '1'],
    ['nope', '0'],
  ])('offset=%s is asked for as %s', async (offset, sent) => {
    stub = stubFetch({ 're:^/api/cg/': { body: { amendments: [], pagination: { count: 120 } } } });
    open('amendments', { offset });
    await screen.findByRole('link', { name: 'Open this list on congress.gov' });
    await screen.findAllByText(sent === '0' ? /No amendments found/ : 'There is nothing on this page.');
    expect(stub.callsTo(`/api/cg/amendment/${C}`).map((c) => c.query.get('offset'))).toEqual([sent]);
  });
});

describe('a record with a field missing', () => {
  const rows = () => screen.getAllByTestId('collection-row');

  test.each([
    ['bound-record', '/api/cg/bound-congressional-record', 'boundCongressionalRecord', { volumeNumber: 170 }],
    ['congresses', '/api/cg/congress', 'congresses', { name: '12th Congress' }],
    ['requirements', '/api/cg/house-requirement', 'houseRequirements', { updateDate: '2025-01-03' }],
  ])('%s: the part is left out, and a row with nothing to open is not a link', async (key, path, array, item) => {
    stub = stubFetch({ [path]: { body: { [array]: [item], pagination: { count: 1 } } } });
    open(key);
    await screen.findAllByTestId('collection-row');
    expect(rows()[0]!.textContent).not.toMatch(/undefined|NaN|null|Invalid/);
    expect(rows()[0]!.closest('a')).toBeNull();
    expect(within(rows()[0]!).queryByRole('link')).not.toBeInTheDocument();
    // Nothing is asked for about a record with no number.
    expect(stub.calls).toHaveLength(1);
  });
});

test('one record sent as an object is a list of one', async () => {
  stub = stubFetch({ '/api/cg/crsreport': { body: { CRSReports: { id: 'R1', title: 'The only report' }, pagination: { count: 1 } } } });
  open('crs');
  expect(await screen.findByText('The only report')).toBeInTheDocument();
});
