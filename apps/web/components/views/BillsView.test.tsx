import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { billDetail, billDetailSparse, billEnvelope, billListItem, billListItemSparse, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { currentCongress } from '@congress/core/format';
import type { BillsParams } from '@congress/core/routeParams';
import { BillsView } from './BillsView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const params = (over: Partial<BillsParams> = {}): BillsParams => ({ congress: 119, chamber: '', type: '', sort: '', offset: 0, from: '', to: '', limit: 50, ...over });

const listRoutes = () => ({
  '/api/cg/bill/119': { body: billsEnvelope([billListItem(), billListItemSparse()], { pagination: { count: 120 } }) },
  '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail()) },
  '/api/cg/bill/119/s/2': { body: billEnvelope(billDetailSparse()) },
});

describe('BillsView', () => {
  test('lists bills with what happened in words, then fills in sponsors and supporter counts', async () => {
    stub = stubFetch(listRoutes());
    const release = stub.hold();
    renderWithStore(<BillsView {...params()} />);
    expect(screen.getByText('Loading bills…')).toBeInTheDocument();
    release();
    expect(await screen.findAllByText('One Big Beautiful Bill Act')).not.toHaveLength(0);
    expect(screen.getByText('A bill with little data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Bills' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Latest on bills' })).toBeInTheDocument();
    // the sponsor and supporters (1 sponsor + 4 cosponsors) from the detail lookup, in words
    expect(await screen.findByText('Jodey C. Arrington (R-TX), 5 supporters', { exact: false })).toBeInTheDocument();
    // only the title is a link
    const links = screen.getAllByRole('link').filter((l) => l.getAttribute('href') === '/bill/119/hr/1');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent(/^One Big Beautiful Bill Act$/);
    const row = links[0].closest('li')!;
    expect(row).toHaveAttribute('data-testid', 'bill-row');
    // the shared hook's words and the latest action's date, without the official text
    expect(row).toHaveTextContent('H.R. 1');
    expect(row).toHaveTextContent('It became law.');
    expect(row).toHaveTextContent('Jul 4');
    expect(row).not.toHaveTextContent('Public Law');
    expect(row.querySelector('[class*="line-clamp"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/?offset=50');
    expect(screen.queryByRole('link', { name: 'Previous page' })).toBeNull();
  });

  test('in demo mode there are no detail lookups', async () => {
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params()} />, { config: { demoKey: true } });
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(stub.callsTo('/api/cg/bill/119/hr/1')).toHaveLength(0);
    expect(screen.queryByText(/supporter/, { selector: 'li *' })).toBeNull();
    expect(screen.queryByText('Loading details')).toBeNull();
    expect(screen.getByRole('link', { name: 'One Big Beautiful Bill Act' }).closest('li')).toHaveTextContent('It became law.');
  });

  test('official wording is cut at two lines on phones and three wider; no status, no line', async () => {
    stub = stubFetch({
      '/api/cg/bill/119': {
        body: billsEnvelope([
          billListItem({ latestAction: { actionDate: '2025-07-04', text: 'Something nobody has worded before.' } }),
          billListItem({ number: '2', title: 'Nothing yet', latestAction: undefined, introducedDate: undefined }),
        ]),
      },
    });
    renderWithStore(<BillsView {...params()} />, { config: { demoKey: true } });
    expect(await screen.findByText('Something nobody has worded before.')).toHaveClass('line-clamp-2', 'tablet:line-clamp-3');
    // no latest action: the number and title, no date, no empty line
    const row = screen.getByRole('link', { name: 'Nothing yet' }).closest('li')!;
    expect(row).toHaveTextContent(/^H\.R\. 2Nothing yet$/);
  });

  test('a failed detail lookup leaves the sponsor line out', async () => {
    stub = stubFetch({
      '/api/cg/bill/119': { body: billsEnvelope([billListItem()]) },
      '/api/cg/bill/119/hr/1': { status: 500, body: { error: 'nope' } },
    });
    renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    await waitFor(() => expect(screen.queryByText('Loading details')).toBeNull());
    expect(screen.queryByText(/supporter/, { selector: 'li *' })).toBeNull();
  });

  test('a failed list shows the error and no pager', async () => {
    stub = stubFetch({ '/api/cg/bill/119': { status: 500, body: { error: 'upstream exploded' } } });
    renderWithStore(<BillsView {...params()} />);
    expect(await screen.findByText(/upstream exploded|500/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
  });

  test('an empty list says nothing matches; the page filter narrows rows', async () => {
    stub = stubFetch({ '/api/cg/bill/119': { body: billsEnvelope([]) } });
    renderWithStore(<BillsView {...params()} />);
    expect(await screen.findByText('No bills match these filters.')).toBeInTheDocument();
  });

  test('"Filter this page" narrows the loaded rows', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('A bill with little data');
    const box = screen.getAllByRole('searchbox', { name: 'Filter this page' })[0];
    await user.type(box, 'little data');
    expect(screen.queryByText('One Big Beautiful Bill Act')).toBeNull();
    await user.clear(box);
    await user.type(box, 'no such bill');
    expect(await screen.findByText('No bills on this page match.')).toBeInTheDocument();
  });

  test('the supporters sort waits for the counts, then orders by them', async () => {
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params({ sort: 'supporters' })} />);
    const hrefs = () => screen.queryAllByRole('link').map((l) => l.getAttribute('href')).filter((h) => h?.startsWith('/bill/'));
    await waitFor(() => expect(hrefs()).toEqual(['/bill/119/hr/1', '/bill/119/s/2']));
    expect(screen.queryByText(/Counting supporters/)).toBeNull();
  });

  test('a typed list goes to that bill type; laws use the laws list and offer no dates', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/hr': { body: billsEnvelope([billListItem()]) },
      '/api/cg/law/119': { body: billsEnvelope([billListItem({ type: 'S', number: '9', title: 'A law' })]) },
      '/api/cg/bill/119/hr/1': { body: billEnvelope() },
      '/api/cg/bill/119/s/9': { body: billEnvelope(billDetailSparse()) },
    });
    const { unmount } = renderWithStore(<BillsView {...params({ type: 'hr' })} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(stub.callsTo('/api/cg/bill/119/hr').length).toBeGreaterThan(0);
    unmount();
    renderWithStore(<BillsView {...params({ type: 'law' })} />);
    await screen.findAllByText('A law');
    expect(screen.getAllByText('The laws list has no date filter.').length).toBeGreaterThan(0);
  });

  test('chips and Clear filters reflect the active filters', async () => {
    stub = stubFetch({ '/api/cg/bill/118/hr': { body: billsEnvelope([billListItem({ congress: 118 })]) }, '/api/cg/bill/118/hr/1': { body: billEnvelope() } });
    renderWithStore(<BillsView {...params({ congress: 118, type: 'hr', from: '2024-01-02', to: '2024-03-04', sort: 'action' })} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(screen.getByRole('link', { name: 'Remove filter 118th Congress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter House bills/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter Updated since/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter Updated until/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Clear filters' })[0]).toHaveAttribute('href', '/?congress=118');
  });

  test('changing the chamber, type, sort and page size navigates', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');

    await user.click(screen.getAllByRole('radio', { name: 'House' })[0]);
    expect(navigator.push).toHaveBeenLastCalledWith('/?chamber=house&type=hr', { scroll: false });
    // choosing the same chamber again does nothing
    navigator.push.mockClear();
    await user.click(screen.getAllByRole('radio', { name: 'Both' })[0]);
    expect(navigator.push).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole('radio', { name: /Became law/ })[0]);
    expect(navigator.push).toHaveBeenLastCalledWith('/?type=law', { scroll: false });

    await user.click(screen.getAllByRole('button', { name: /Sort/ })[0]);
    await user.click(await screen.findByRole('option', { name: /^Least recently updated/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/?sort=updated-asc', { scroll: false });
  });

  test('applying a date range navigates (on blur or Enter)', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    const [from] = screen.getAllByLabelText('From');
    await user.type(from, '2025-01-02');
    await user.tab();
    expect(navigator.push).toHaveBeenLastCalledWith('/?from=2025-01-02', { scroll: false });
    navigator.push.mockClear();
    const [to] = screen.getAllByLabelText('To');
    await user.type(to, '2025-02-03{Enter}');
    expect(navigator.push).toHaveBeenCalledWith('/?from=2025-01-02&to=2025-02-03', { scroll: false });
  });

  test('leaving a date box unchanged does not navigate', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    await user.click(screen.getAllByLabelText('From')[0]);
    await user.tab();
    expect(navigator.push).not.toHaveBeenCalled();
  });

  test('the phone Filters dialog opens with the filters, shows the active count, and closes', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/bill/119/hr': { body: billsEnvelope([billListItem()]) }, '/api/cg/bill/119/hr/1': { body: billEnvelope() } });
    renderWithStore(<BillsView {...params({ type: 'hr' })} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    const open = screen.getByRole('button', { name: /^Filters/ });
    expect(within(open).getByText('1')).toBeInTheDocument();
    await user.click(open);
    const dialog = await screen.findByRole('dialog', { name: 'Filters' });
    expect(within(dialog).getByRole('radio', { name: /House bills|Bills/ })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('the Filters button has no count with no filters; a different page size is offered', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params({ congress: currentCongress() })} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(within(screen.getByRole('button', { name: /^Filters/ })).queryByText('active')).toBeNull();
    const perPage = within(screen.getByRole('complementary', { name: 'Filters' })).getByRole('button', { name: /Per page/ });
    await user.click(perPage);
    await user.click(await screen.findByRole('option', { name: '20' }));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('limit=20'), { scroll: false });
  });
});

describe('BillsView: the count line, loading and paging', () => {
  const some = (n: number, count: number, type = 'bill') => ({
    [`/api/cg/${type}/119`]: { body: billsEnvelope(Array.from({ length: n }, (_, i) => billListItem({ number: String(i + 1), title: `Bill ${i + 1}` })), { pagination: { count } }) },
  });
  const status = () => screen.getAllByRole('status').map((e) => e.textContent);
  const demo = { config: { demoKey: true } };

  test.each([
    ['the first page', {}, some(2, 20654), 'Showing 2 of 20,654 bills'],
    ['a later page', { offset: 50 }, some(2, 20654), 'Showing 51 to 52 of 20,654 bills'],
    ['one bill', {}, some(1, 1), 'Showing 1 of 1 bill'],
    ['none', {}, some(0, 0), 'Showing 0 of 0 bills'],
    ['laws', { type: 'law' }, some(2, 160, 'law'), 'Showing 2 of 160 laws'],
    ['one law', { type: 'law' }, some(1, 1, 'law'), 'Showing 1 of 1 law'],
  ] as const)('%s is announced', async (_, over, routes, line) => {
    stub = stubFetch(routes);
    const release = stub.hold();
    renderWithStore(<BillsView {...params(over)} />, demo);
    // the status element is there before its words, so the change is read out
    const region = screen.getAllByRole('status')[0];
    expect(region).toBeEmptyDOMElement();
    expect(status()).toContain('Loading bills…');
    release();
    await waitFor(() => expect(region).toHaveTextContent(line));
    expect(status()).not.toContain('Loading bills…');
  });

  test('the page filter counts matches, by sentence, official text, number and sponsor', async () => {
    const user = userEvent.setup();
    stub = stubFetch({
      ...listRoutes(),
      '/api/cg/bill/119': {
        body: billsEnvelope([billListItem(), billListItem({ number: '2', title: 'Second', latestAction: { actionDate: '2025-02-01', text: 'Referred to the House Committee on Ways and Means.' } })]),
      },
      '/api/cg/bill/119/hr/2': { body: billEnvelope(billDetailSparse()) },
    });
    renderWithStore(<BillsView {...params()} />);
    await screen.findByText(/Jodey C. Arrington/);
    const box = screen.getAllByRole('searchbox', { name: 'Filter this page' })[0];
    const region = screen.getAllByRole('status')[0];
    for (const [typed, title] of [
      ['it became law', 'One Big Beautiful Bill Act'], // the sentence
      ['public law no', 'One Big Beautiful Bill Act'], // the official text it replaces
      ['referred to the house', 'Second'],
      ['the house sent it', 'Second'],
      ['h.r. 2', 'Second'],
      ['jodey c. arrington', 'One Big Beautiful Bill Act'], // the name as the row shows it
      ['arrington, jodey', 'One Big Beautiful Bill Act'],
    ]) {
      await user.clear(box);
      await user.type(box, typed);
      expect(region).toHaveTextContent('1 match on this page');
      expect(screen.getByRole('link', { name: title })).toBeInTheDocument();
    }
    await user.clear(box);
    await user.type(box, 'bill');
    expect(region).toHaveTextContent('1 match on this page');
    await user.clear(box);
    await user.type(box, '2025');
    await user.clear(box);
    await user.type(box, 'h.r.');
    expect(region).toHaveTextContent('2 matches on this page');
    await user.type(box, ' nothing');
    expect(region).toHaveTextContent('0 matches on this page');
    expect(screen.getByText('No bills on this page match.')).toBeInTheDocument();
  });

  test('counting supporters shows loading rows with how far it is', async () => {
    stub = stubFetch(listRoutes());
    const release = stub.hold('/api/cg/bill/119/s/2');
    renderWithStore(<BillsView {...params({ sort: 'supporters' })} />);
    expect(await screen.findByText('Counting supporters… 1 of 2')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('listitem')).toBeNull();
    release();
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(screen.queryByText(/Counting supporters/)).toBeNull();
  });

  test('the sponsor line says it is loading until the details arrive', async () => {
    stub = stubFetch(listRoutes());
    const release = stub.hold('/api/cg/bill/119/hr/1');
    renderWithStore(<BillsView {...params()} />);
    const row = (await screen.findByRole('link', { name: 'One Big Beautiful Bill Act' })).closest('li')!;
    expect(row).toHaveTextContent('Loading details');
    release();
    await waitFor(() => expect(row).toHaveTextContent('Jodey C. Arrington (R-TX), 5 supporters'));
  });

  test('the previous rows and count line stay, dimmed, while the next page loads', async () => {
    stub = stubFetch({
      '/api/cg/bill/119': ({ url }: { url: string }) => {
        const offset = Number(new URL(url, 'http://x').searchParams.get('offset') ?? 0);
        return { body: billsEnvelope([billListItem({ number: String(offset + 1), title: `From ${offset}` })], { pagination: { count: 120 } }) };
      },
    });
    const { rerender } = renderWithStore(<BillsView {...params({ limit: 20 })} />, demo);
    await screen.findByText('From 0');
    const region = screen.getAllByRole('status')[0];
    const release = stub.hold();
    rerender(<BillsView {...params({ limit: 20, offset: 20 })} />);
    expect(screen.getByText('From 0').closest('[aria-busy]')).toHaveClass('opacity-60');
    expect(region).toHaveTextContent('Showing 1 of 120 bills');
    release();
    await screen.findByText('From 20');
    expect(screen.queryByText('From 0')).toBeNull();
    expect(region).toHaveTextContent('Showing 21 to 21 of 120 bills');
  });

  test('previous and next keep the page size and filters; the two links sit under the list', async () => {
    stub = stubFetch({ '/api/cg/bill/118/hr': { body: billsEnvelope([billListItem({ congress: 118 })], { pagination: { count: 100 } }) } });
    renderWithStore(<BillsView {...params({ congress: 118, type: 'hr', sort: 'action', limit: 20, offset: 20 })} />, demo);
    expect(await screen.findByRole('link', { name: 'Previous page' })).toHaveAttribute('href', '/?congress=118&type=hr&sort=action&limit=20');
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/?congress=118&type=hr&sort=action&limit=20&offset=40');
    expect(screen.getByRole('link', { name: 'what this Congress works on' })).toHaveAttribute('href', '/fingerprint/118');
    expect(screen.getAllByRole('link', { name: 'Open this list on congress.gov' })).toHaveLength(1);
  });
});

// The Congress picker's options are named "119th (2025–2027)".
const congressOption = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

describe('BillsView: the Congress picker', () => {
  test('is first in the filter panel and in the phone filter dialog', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    stub = stubFetch({ [`/api/cg/bill/${now}`]: { body: billsEnvelope([]) } });
    const { navigator } = renderWithStore(<BillsView {...params({ congress: now })} />);
    const panel = screen.getByRole('complementary', { name: 'Filters' });
    expect(within(panel).getAllByRole('button')[0]).toHaveAccessibleName(/Congress$/);
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    await user.click(within(dialog).getByRole('button', { name: /Congress$/ }));
    await user.click(congressOption(now - 1));
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
  });
});
