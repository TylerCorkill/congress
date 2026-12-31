import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, FlatList, type ScaledSize } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh } from '@congress/test-utils/fixtures/mobile-helpers';
import { billDetail, billDetailSparse, billEnvelope, billListItem, billListItemSparse, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { withStatus } from '@congress/core/bills';
import { currentCongress, fmtDate } from '@congress/core/format';
import { parseBillsParams } from '@congress/core/routeParams';
import { BillsScreen } from './BillsScreen';

const C = currentCongress();

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const items = [
  billListItem({ number: '1', latestAction: { actionDate: '2025-01-01', text: 'Older action' } }),
  billListItem({ number: '2', title: 'Second bill', latestAction: { actionDate: '2025-06-01', text: 'Newer action' } }),
  billListItemSparse({ type: 'S', number: '3' }),
];

const routes = () => ({
  [`/api/cg/bill/${C}`]: { delay: 30, body: billsEnvelope(items, { pagination: { count: 120 } }) },
  [`/api/cg/bill/${C}/hr`]: { body: billsEnvelope(items) },
  [`/api/cg/law/${C}`]: { body: billsEnvelope([billListItem()]) },
  [`/api/cg/bill/${C}/hr/1`]: { body: billEnvelope(billDetail({ cosponsors: { count: 3, countIncludingWithdrawnCosponsors: 3, url: '' } })) },
  [`/api/cg/bill/${C}/hr/2`]: { body: billEnvelope(billDetailSparse({ sponsors: undefined })) },
  [`/api/cg/bill/${C}/s/3`]: { status: 500, body: { error: 'x' } },
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const params = (sp: Record<string, string> = {}) => parseBillsParams(sp);

describe('BillsScreen', () => {
  test('lists bills with supporters and sponsors, links the rows', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    expect(screen.getByText('Loading bills…')).toBeTruthy();
    release();
    expect((await screen.findAllByTestId('bill-row')).length).toBe(3);
    await waitFor(() => expect(screen.getAllByLabelText(/supporters/i).length).toBeGreaterThan(0));
    await fireEvent.press(screen.getAllByTestId('bill-row')[0]);
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/bill\//), undefined);
    await pressInAll(screen, fireEvent as never);
    await fireEvent.press(screen.getByText(/Open this list on congress.gov/));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalled();
  });

  test('a row shows its status sentence, read out after number and title, and no stage', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />);
    const rows = await screen.findAllByTestId('bill-row');
    const label = (title: string) => rows.map((r) => String(r.props.accessibilityLabel)).find((l) => l.includes(title));
    const b = billListItem();
    const status = withStatus(billListItem({ latestAction: items[0].latestAction })).status!;
    // official text, since 'Older action' is in no wording we know
    expect(status.plain).toBe(false);
    expect(label(`${b.title}.`)).toMatch(new RegExp(`^H\\.R\\. 1: ${b.title}\\. Older action\\. .*${fmtDate('2025-01-01')}$`));
    expect(screen.getByText(/Older action/).props.numberOfLines).toBe(2);
    expect(label('A bill with little data')).toBe('S. 3: A bill with little data. Supporter count unavailable');
    expect(screen.queryByText('Introduced')).toBeNull();
    // at large text the supporter count moves under the number, not off the row
    expect(screen.getByText('H.R. 1').parent).toHaveStyle({ flexWrap: 'wrap' });
  });

  test('a law row says so in a sentence', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { body: billsEnvelope([billListItem()]) } });
    await renderWithStore(<BillsScreen params={params()} />);
    const row = await screen.findByTestId('bill-row');
    expect(row.props.accessibilityLabel).toContain('. It became law');
    expect(screen.getByText(/It became law\./).props.numberOfLines).toBeUndefined();
    expect(screen.queryByText('Became law')).toBeNull();
  });

  test('pull to refresh shows the spinner while the list reloads, then settles', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}`]: { delay: 60, body: billsEnvelope(items, { pagination: { count: 120 } }) } });
    await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    const refreshing = () => screen.container.queryAll((i) => !!(i.props.refreshControl as unknown))[0].props.refreshControl as { props: { refreshing: boolean; onRefresh: () => void } };
    expect(refreshing().props.refreshing).toBe(false);
    const release = stub.hold(`/api/cg/bill/${C}`);
    await act(async () => {
      refreshing().props.onRefresh();
    });
    await waitFor(() => expect(refreshing().props.refreshing).toBe(true));
    release();
    await waitFor(() => expect(refreshing().props.refreshing).toBe(false));
    expect(screen.getAllByTestId('bill-row').length).toBe(3);
  });

  test('counting, then list (the header shows progress)', async () => {
    stub = stubFetch({ ...routes(), [`/api/cg/bill/${C}/hr/1`]: { delay: 50, body: billEnvelope(billDetail()) } });
    const release = stub.hold(`/api/cg/bill/${C}/hr/1`);
    await renderWithStore(<BillsScreen params={params({ sort: 'supporters' })} />);
    expect(await screen.findByText(/Counting supporters/)).toBeTruthy();
    release();
    await screen.findAllByTestId('bill-row');
  });

  test('error and empty states', async () => {
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { status: 500, body: { error: 'boom' } } });
    await renderWithStore(<BillsScreen params={params()} />);
    expect(await screen.findByLabelText(/./, { includeHiddenElements: true })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading bills…')).toBeNull());
    stub.restore();
    stub = stubFetch({ [`/api/cg/bill/${C}`]: { body: billsEnvelope([]) } });
    await renderWithStore(<BillsScreen params={params()} />);
    expect(await screen.findByText('No bills match these filters.')).toBeTruthy();
  });

  test('phones filter in a sheet: chamber, type, sort, search, dates, clear', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params({ chamber: 'house', from: '2025-01-01' })} />);
    await screen.findAllByTestId('bill-row');
    expect(screen.getByText('Filters (2)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filters-button'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    expect(navigator.push).toHaveBeenCalled();
    const types = screen.getAllByTestId(/^type-/);
    await fireEvent.press(types[1]);
    await fireEvent.press(types[0]); // the selected one: no navigation
    await fireEvent.press(types.at(-1)!);
    await fireEvent.changeText(screen.getByLabelText('From'), '2025-02-02');
    await fireEvent(screen.getByLabelText('From'), 'submitEditing');
    await fireEvent.changeText(screen.getByLabelText('To'), 'nope');
    expect(screen.getByText('Use YYYY-MM-DD.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('To'), '2025-03-03');
    await fireEvent.press(screen.getByText('Apply dates'));
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'second');
    await fireEvent.press(screen.getByText('Clear filters'));
    await fireEvent.press(screen.getByTestId('sheet-done'));
  });

  test('tablets show the filters in a rail; laws have no date filter', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params({ type: 'law' })} />);
    await screen.findAllByTestId('bill-row');
    expect(screen.getByText('The laws list has no date filter.')).toBeTruthy();
    expect(screen.queryByTestId('filters-button')).toBeNull();
    await pressInAll(screen, fireEvent as never);
  });

  test('tablet rows, demo key', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<BillsScreen params={params()} />, { config: { demoKey: true } });
    expect((await screen.findAllByTestId('bill-row')).length).toBe(3);
    expect(screen.getByTestId('demo-banner')).toBeTruthy();
  });

  test('filter this page: no match says so; per page and paging on tablets', async () => {
    wide();
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    await fireEvent.press(screen.getByLabelText('Results per page'));
    await fireEvent.press(screen.getByText('100'));
    expect(navigator.push).toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'zzzz-no-match');
    expect(await screen.findByText('No bills on this page match.')).toBeTruthy();
    await scrollAndRefresh(screen, act);
  });

  test('a new page, set in place, starts at the top', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    stub = stubFetch(routes());
    const view = await renderWithStore(<BillsScreen params={params()} />);
    await screen.findAllByTestId('bill-row');
    scroll.mockClear();
    await view.rerender(<BillsScreen params={params({ offset: '20' })} />);
    expect(scroll).toHaveBeenCalledWith({ offset: 0, animated: false });
  });
});
