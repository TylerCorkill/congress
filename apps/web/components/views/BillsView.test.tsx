import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { decemberWeekRoutes } from '@congress/test-utils/fixtures/frontPage';
import { billDetail, billDetailSparse, billEnvelope, billListItem, billListItemSparse, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { currentCongress } from '@congress/core/format';
import type { BillsParams } from '@congress/core/routeParams';
import { BillsView } from './BillsView';

let stub: FetchStub;
// The fixtures are the 119th Congress's: today is held there.
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const params = (over: Partial<BillsParams> = {}): BillsParams => ({ congress: 119, chamber: '', type: '', sort: '', offset: 0, from: '', to: '', limit: 50, ...over });

const more = () => screen.getByRole('button', { name: /^More filters/ });
const openMore = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(more());
  return within(screen.getByRole('group', { name: 'More filters' }));
};
const pick = async (user: ReturnType<typeof userEvent.setup>, select: RegExp, option: RegExp | string) => {
  await user.click(within(screen.getByRole('group', { name: 'More filters' })).getByRole('button', { name: select }));
  await user.click(await screen.findByRole('option', { name: option }));
};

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
    // on the count line, which is announced, and under the rows, which aren't
    const [line, rows] = screen.getAllByText('Loading bills…');
    expect(line).toHaveAttribute('role', 'status');
    expect(rows).not.toHaveAttribute('role');
    release();
    expect(await screen.findAllByText('One Big Beautiful Bill Act')).not.toHaveLength(0);
    expect(screen.getByText('A bill with little data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Bills' })).toBeInTheDocument();
    expect(document.title).toBe('Bills | Congress');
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

  test('a failed list can be tried again, and focus stays on the page', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/bill/119': { status: 500, body: { error: 'upstream exploded' } } });
    renderWithStore(
      <main>
        <BillsView {...params()} />
      </main>,
    );
    // held, so the loading rows are seen in the error's place
    const again = async () => {
      const release = stub.hold();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findAllByText('Loading bills…');
      release();
    };
    await screen.findByRole('button', { name: 'Try again' });
    await again();
    // failed again: the new error has the focus
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
    stub.set(listRoutes());
    await again();
    expect((await screen.findAllByTestId('bill-row')).length).toBe(2);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Bills' })).toHaveFocus());
    // and the list has no box with its own address
    expect(screen.queryByTitle(/list's URL/)).toBeNull();
  });

  test('an empty list says nothing matches; the page filter narrows rows', async () => {
    stub = stubFetch({ '/api/cg/bill/119': { body: billsEnvelope([]) } });
    renderWithStore(<BillsView {...params({ from: '2025-02-01' })} />);
    expect(await screen.findByText('No bills match these filters.')).toBeInTheDocument();
  });

  test('"Filter this page" narrows the loaded rows', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('A bill with little data');
    const box = screen.getByRole('searchbox', { name: 'Filter this page' });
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
    const panel = await openMore(userEvent.setup());
    expect(panel.getByText('The laws list has no date filter.')).toBeInTheDocument();
    expect(panel.getByLabelText('Updated from')).toBeDisabled();
    expect(panel.getByLabelText('Updated to')).toBeDisabled();
  });

  test('chips and Clear reflect the active filters', async () => {
    stub = stubFetch({ '/api/cg/bill/118/hr': { body: billsEnvelope([billListItem({ congress: 118 })]) }, '/api/cg/bill/118/hr/1': { body: billEnvelope() } });
    renderWithStore(<BillsView {...params({ congress: 118, type: 'hr', from: '2024-01-02', to: '2024-03-04', sort: 'action' })} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(screen.getByRole('link', { name: 'Remove filter 118th Congress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter House bills/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter Updated since/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Remove filter Updated until/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear' })).toHaveAttribute('href', '/?congress=118');
  });

  test('changing the chamber, type, sort and page size navigates', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    const from = within(screen.getByRole('radiogroup', { name: 'From' }));

    await user.click(from.getByRole('radio', { name: 'House' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/?chamber=house&type=hr', { scroll: false });
    // choosing the same chamber again does nothing
    navigator.push.mockClear();
    await user.click(from.getByRole('radio', { name: 'Both' }));
    expect(navigator.push).not.toHaveBeenCalled();

    await openMore(user);
    await pick(user, /Type$/, 'Became law');
    expect(navigator.push).toHaveBeenLastCalledWith('/?type=law', { scroll: false });
    await pick(user, /Sort$/, /^Least recently updated/);
    expect(navigator.push).toHaveBeenLastCalledWith('/?sort=updated-asc', { scroll: false });
    await pick(user, /Per page$/, '20');
    expect(navigator.push).toHaveBeenLastCalledWith('/?limit=20', { scroll: false });
    await pick(user, /Congress$/, new RegExp(`^${currentCongress() - 1}`));
    expect(navigator.push).toHaveBeenLastCalledWith(`/?congress=${currentCongress() - 1}`, { scroll: false });
  });

  test('every address parameter is shown by its control', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/bill/118/hjres': { body: billsEnvelope([billListItem({ congress: 118, type: 'HJRES' })], { pagination: { count: 100 } }) } });
    renderWithStore(
      <BillsView {...params({ congress: 118, chamber: 'house', type: 'hjres', sort: 'action', from: '2024-01-02', to: '2024-03-04', limit: 20, offset: 20 })} />,
      { config: { demoKey: true } },
    );
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(screen.getByRole('radio', { name: 'House' })).toBeChecked();
    const panel = await openMore(user);
    expect(panel.getByRole('button', { name: /Type$/ })).toHaveTextContent('Joint resolutions (H.J.Res.)');
    expect(panel.getByLabelText('Updated from')).toHaveValue('2024-01-02');
    expect(panel.getByLabelText('Updated to')).toHaveValue('2024-03-04');
    expect(panel.getByRole('button', { name: /Sort$/ })).toHaveTextContent('Latest action, newest');
    expect(panel.getByRole('button', { name: /Per page$/ })).toHaveTextContent('20');
    expect(panel.getByRole('button', { name: /Congress$/ })).toHaveTextContent('118th');
    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/?congress=118&chamber=house&type=hjres&sort=action&from=2024-01-02&to=2024-03-04&limit=20',
    );
  });

  test('on the demo key the supporters sort is offered, disabled, with its reason', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params()} />, { config: { demoKey: true } });
    await screen.findAllByText('One Big Beautiful Bill Act');
    const panel = await openMore(user);
    await user.click(panel.getByRole('button', { name: /Sort$/ }));
    expect(await screen.findByRole('option', { name: 'Most supporters (this page) (needs API key)' })).toHaveAttribute('aria-disabled', 'true');
  });

  test('applying a date range navigates (on blur or Enter)', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    const panel = await openMore(user);
    await user.type(panel.getByLabelText('Updated from'), '2025-01-02');
    await user.tab();
    expect(navigator.push).toHaveBeenLastCalledWith('/?from=2025-01-02', { scroll: false });
    navigator.push.mockClear();
    await user.type(panel.getByLabelText('Updated to'), '2025-02-03{Enter}');
    expect(navigator.push).toHaveBeenCalledWith('/?from=2025-01-02&to=2025-02-03', { scroll: false });
  });

  test('leaving a date box unchanged does not navigate', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { navigator } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    const panel = await openMore(user);
    await user.click(panel.getByLabelText('Updated from'));
    await user.tab();
    expect(navigator.push).not.toHaveBeenCalled();
  });

  test('"More filters" opens and closes by keyboard, reports it, and stays open as the list reloads', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    const { rerender } = renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    // one set of filters, and it starts closed
    expect(screen.queryByRole('group', { name: 'More filters' })).toBeNull();
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('searchbox', { name: 'Filter this page' })).toHaveLength(1);
    expect(more()).toHaveAttribute('aria-expanded', 'false');
    act(() => more().focus());
    await user.keyboard('{Enter}');
    expect(more()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'More filters' })).toHaveAttribute('id', more().getAttribute('aria-controls'));
    rerender(<BillsView {...params({ from: '2025-01-01' })} />);
    expect(more()).toHaveAttribute('aria-expanded', 'true');
    // the date boxes follow the address
    expect(screen.getByLabelText('Updated from')).toHaveValue('2025-01-01');
    act(() => more().focus());
    await user.keyboard(' ');
    expect(screen.queryByRole('group', { name: 'More filters' })).toBeNull();
  });

  test.each([
    ['nothing', {}, 'More filters'],
    ['a chamber and its own first type', { chamber: 'house', type: 'hr' }, 'More filters'],
    ['another type of a chamber', { chamber: 'house', type: 'hres' }, 'More filters, 1 on'],
    ['a sort and a page size', { sort: 'action', limit: 20 }, 'More filters, 2 on'],
    ['everything', { congress: 118, type: 'hr', sort: 'action', limit: 100, from: '2024-01-01', to: '2024-02-01' }, 'More filters, 6 on'],
    ['laws, which take no dates', { type: 'law', from: '2024-01-01', to: '2024-02-01' }, 'More filters, 1 on'],
  ] as const)('the button counts %s', (_, over, name) => {
    stub = stubFetch();
    renderWithStore(<BillsView {...params(over)} />);
    expect(more()).toHaveAccessibleName(name);
  });

  test('"Clear" goes to the plain list for the Congress and empties the search', async () => {
    const user = userEvent.setup();
    stub = stubFetch(listRoutes());
    renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    expect(screen.queryByRole('link', { name: 'Clear' })).toBeNull();
    const box = screen.getByRole('searchbox', { name: 'Filter this page' });
    await user.type(box, 'little');
    const clear = screen.getByRole('link', { name: 'Clear' });
    expect(clear).toHaveAttribute('href', '/');
    await user.click(clear);
    expect(box).toHaveValue('');
    expect(screen.queryByRole('link', { name: 'Clear' })).toBeNull();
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
    ['none', {}, some(0, 0), 'congress.gov lists no bills for the 119th Congress yet.'],
    ['laws', { type: 'law' }, some(2, 160, 'law'), 'Showing 2 of 160 laws'],
    ['one law', { type: 'law' }, some(1, 1, 'law'), 'Showing 1 of 1 law'],
  ] as const)('%s is announced', async (_, over, routes, line) => {
    stub = stubFetch(routes);
    const release = stub.hold();
    renderWithStore(<BillsView {...params(over)} />, demo);
    // the status element is there before its words, so the change is read out
    const region = screen.getAllByRole('status')[0];
    expect(region).toHaveTextContent('Loading bills…');
    release();
    await waitFor(() => expect(status()).not.toContain('Loading bills…'));
    await waitFor(() => expect(region).toHaveTextContent(line));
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
    const box = screen.getByRole('searchbox', { name: 'Filter this page' });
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
    expect((await screen.findAllByText('Counting supporters… 1 of 2'))[0]).toHaveAttribute('role', 'status');
    expect(screen.getAllByRole('status').filter((e) => e.textContent?.startsWith('Counting'))).toHaveLength(1);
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

describe('BillsView: "This Congress so far"', () => {
  // the list asks for a page of bills; the frame for one row
  const routes = (c = 119): StubRoutes => ({
    [`/api/cg/bill/${c}`]: ({ query }) => ({ body: billsEnvelope([billListItem()], { pagination: { count: query.get('limit') === '1' ? 20654 : 120 } }) }),
    [`/api/cg/law/${c}`]: { body: billsEnvelope([billListItem()], { pagination: { count: 162 } }) },
  });
  const demo = { config: { demoKey: true } };

  test('shows both totals between the title and the list, on the demo key and with filters', async () => {
    stub = stubFetch(routes());
    renderWithStore(<BillsView {...params({ sort: 'action' })} />, demo);
    const title = await screen.findByRole('heading', { level: 2, name: 'This Congress so far' });
    expect(screen.getAllByRole('term').map((e) => e.textContent)).toEqual(['Introduced', 'Became law']);
    expect(screen.getAllByRole('definition').map((e) => e.textContent)).toEqual(['20,654', '162']);
    const order = (a: Element, b: Element) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(order(screen.getByRole('heading', { level: 1 }), title)).toBeTruthy();
    expect(order(title, screen.getByRole('heading', { name: 'Latest on bills' }))).toBeTruthy();
  });

  test('the list does not wait for it', async () => {
    stub = stubFetch(routes());
    const release = stub.hold('/api/cg/law/119');
    renderWithStore(<BillsView {...params()} />, demo);
    await screen.findByRole('link', { name: 'One Big Beautiful Bill Act' });
    expect(screen.queryByRole('heading', { name: 'This Congress so far' })).toBeNull();
    release();
    await screen.findByRole('heading', { name: 'This Congress so far' });
  });

  test('a later page shows no frame and asks for no totals', async () => {
    stub = stubFetch(routes());
    renderWithStore(<BillsView {...params({ offset: 50 })} />, demo);
    await screen.findByRole('link', { name: 'One Big Beautiful Bill Act' });
    expect(screen.queryByRole('heading', { name: 'This Congress so far' })).toBeNull();
    expect(stub.callsTo('/api/cg/law/119')).toHaveLength(0);
  });

  test('a past Congress is named', async () => {
    stub = stubFetch(routes(118));
    renderWithStore(<BillsView {...params({ congress: 118 })} />, demo);
    expect(await screen.findByRole('heading', { name: 'The 118th Congress' })).toBeInTheDocument();
  });

  test('no bills yet: no frame', async () => {
    stub = stubFetch({ '/api/cg/bill/119': { body: billsEnvelope([], { pagination: { count: 0 } }) }, '/api/cg/law/119': { body: billsEnvelope([], { pagination: { count: 0 } }) } });
    renderWithStore(<BillsView {...params()} />, demo);
    await screen.findByText(/^congress\.gov lists no bills for the \d+th Congress yet\.$/);
    expect(screen.queryByRole('term')).toBeNull();
  });
});

describe('BillsView: the date boxes and a late navigation', () => {
  test('a date typed while an earlier one is still being applied stays; the address still wins over an untouched box', async () => {
    stub = stubFetch(listRoutes());
    const view = await renderWithStore(<BillsView {...params()} />);
    await screen.findAllByText('One Big Beautiful Bill Act');
    fireEvent.click(more());
    const from = screen.getByLabelText('Updated from');
    const to = screen.getByLabelText('Updated to');
    fireEvent.change(from, { target: { value: '2025-01-01' } });
    fireEvent.blur(from);
    fireEvent.change(to, { target: { value: '2025-06-01' } });
    view.rerender(<BillsView {...params({ from: '2025-01-01' })} />);
    expect(from).toHaveValue('2025-01-01');
    expect(to).toHaveValue('2025-06-01');
    // the same box typed again before its own navigation lands
    fireEvent.change(from, { target: { value: '2025-02-02' } });
    view.rerender(<BillsView {...params({ from: '2025-03-03' })} />);
    expect(from).toHaveValue('2025-02-02');
    // Back or a chip: an untouched box follows
    view.rerender(<BillsView {...params({ from: '2025-03-03', to: '2025-06-01' })} />);
    view.rerender(<BillsView {...params({ from: '2025-03-03' })} />);
    expect(to).toHaveValue('');
  });
});

describe('the front page above the list', () => {
  const week = () => ({ ...decemberWeekRoutes(), ...listRoutes() });
  const h1 = () => screen.getAllByRole('heading', { level: 1 });
  const inDecember = (now = '2026-12-12T12:00:00-05:00') => jest.setSystemTime(Date.parse(now));
  const lead = /^House passes the Farm, Food, and National Security Act of 2026, 376/;

  test('the lead takes the title’s place, with more stories under it', async () => {
    inDecember();
    stub = stubFetch(week());
    const release = stub.hold(/house-vote|law|votes\/senate/);
    renderWithStore(<BillsView {...params()} />);
    // the list doesn't wait, and the page keeps its title meanwhile
    expect(await screen.findAllByText('One Big Beautiful Bill Act')).not.toHaveLength(0);
    expect(screen.getByText('Loading recent votes and laws')).toBeInTheDocument();
    expect(h1().map((h) => h.textContent)).toEqual(['Bills']);
    release();
    expect(await screen.findByRole('link', { name: lead })).toHaveAttribute('href', '/bill/119/hr/11270');
    expect(h1()).toHaveLength(1);
    expect(h1()[0]).toHaveTextContent(lead);
    expect(screen.queryByText('Loading recent votes and laws')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Latest on bills' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Senate agrees to House changes to H.R.\s1520/ })).toHaveAttribute('href', '/bill/119/hr/1520');
    expect(screen.getByRole('row', { name: /^Total/ })).toHaveTextContent('37643');
  });

  test.each([
    ['a quiet week', {}, '2026-12-30T12:00:00-05:00'],
    ['a failed request', { '/api/cg/law/119': { status: 500, body: { error: 'x' } } }, undefined],
  ])('%s: the page starts at the title, with no message', async (_, over, now) => {
    inDecember(now);
    stub = stubFetch({ ...week(), ...over });
    renderWithStore(<BillsView {...params()} />);
    await waitFor(() => expect(screen.queryByText('Loading recent votes and laws')).toBeNull());
    expect(h1().map((h) => h.textContent)).toEqual(['Bills']);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('the demo key: no loading rows and no front page', () => {
    inDecember();
    stub = stubFetch(week());
    renderWithStore(<BillsView {...params()} />, { config: { demoKey: true } });
    expect(screen.queryByText('Loading recent votes and laws')).toBeNull();
    expect(h1().map((h) => h.textContent)).toEqual(['Bills']);
  });

  test.each<[string, Partial<BillsParams>]>([
    ['chamber', { chamber: 'house', type: 'hr' }],
    ['type', { type: 'hr' }],
    ['dates', { from: '2026-01-01' }],
    ['a later page', { offset: 50 }],
    ['sort', { sort: 'action' }],
    ['another Congress', { congress: 118 }],
  ])('%s removes it, and clearing brings it back without loading it again', async (_, over) => {
    inDecember();
    stub = stubFetch(week());
    const view = renderWithStore(<BillsView {...params()} />);
    await screen.findByRole('link', { name: lead });
    const requests = () => stub.calls.filter((c) => /house-vote|law\/119|votes\/senate/.test(c.path)).length;
    const before = requests();
    view.rerender(<BillsView {...params(over)} />);
    expect(screen.queryByRole('link', { name: lead })).toBeNull();
    expect(h1().map((h) => h.textContent)).toEqual(['Bills']);
    view.rerender(<BillsView {...params()} />);
    expect(screen.getByRole('link', { name: lead })).toBeInTheDocument();
    expect(h1()).toHaveLength(1);
    await act(async () => {});
    expect(requests()).toBe(before);
  });
});
