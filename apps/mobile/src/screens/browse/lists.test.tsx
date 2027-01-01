import { afterEach, describe, expect, test } from '@jest/globals';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { currentCongress } from '@congress/core/format';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { CollectionScreen } from './BrowseScreens';

// The list screens over real requests: the web's components/browse/lists.test.tsx.

const C = currentCongress();
let stub: FetchStub;
afterEach(() => stub?.restore());

const open = async (key: string, query: Record<string, string> = {}) => {
  const r = parseCollectionRoute({ key }, query)!;
  await renderWithStore(<CollectionScreen colKey={r.colKey} params={r.params} />);
};

describe('an offset past the end', () => {
  test('says there is nothing on this page, and leads back to the last one', async () => {
    stub = stubFetch({ [`/api/cg/amendment/${C}`]: { body: { amendments: [], pagination: { count: 120 } } } });
    await open('amendments', { offset: '1000' });
    expect(await screen.findByText('There is nothing on this page.')).toBeOnTheScreen();
    expect(screen.queryByText(/No amendments found/)).not.toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Previous page' })).toBeOnTheScreen();
  });

  test.each([
    ['-20', '0'],
    ['1.5', '1'],
  ])('offset=%s is asked for as %s', async (offset, sent) => {
    stub = stubFetch({ 're:^/api/cg/': { body: { amendments: [], pagination: { count: 120 } } } });
    await open('amendments', { offset });
    await screen.findByText(sent === '0' ? /No amendments found/ : 'There is nothing on this page.');
    expect(stub.callsTo(`/api/cg/amendment/${C}`).map((c) => c.query.get('offset'))).toEqual([sent]);
  });
});

describe('a record with a field missing', () => {
  test.each([
    ['bound-record', '/api/cg/bound-congressional-record', 'boundCongressionalRecord', { volumeNumber: 170 }],
    ['congresses', '/api/cg/congress', 'congresses', { name: '12th Congress' }],
    ['requirements', '/api/cg/house-requirement', 'houseRequirements', { updateDate: '2025-01-03' }],
  ])('%s: the part is left out, and a row with nothing to open is not a link', async (key, path, array, item) => {
    stub = stubFetch({ [path]: { body: { [array]: [item], pagination: { count: 1 } } } });
    await open(key);
    expect(await screen.findByTestId('collection-row')).toBeOnTheScreen();
    expect(screen.queryByText(/undefined|NaN|null|Invalid/)).not.toBeOnTheScreen();
    expect(screen.getByTestId('collection-row').props.accessibilityRole).not.toBe('link');
    expect(stub.calls).toHaveLength(1);
  });
});

test('one record sent as an object is a list of one', async () => {
  stub = stubFetch({ '/api/cg/crsreport': { body: { CRSReports: { id: 'R1', title: 'The only report' }, pagination: { count: 1 } } } });
  await open('crs');
  expect(await screen.findByText('The only report')).toBeOnTheScreen();
});
