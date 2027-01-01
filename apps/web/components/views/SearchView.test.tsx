import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import { SEARCH_EXAMPLES } from '@congress/core/views/search';
import { SearchView } from './SearchView';

let stub: FetchStub;
// The fixtures are the 119th Congress's: today is held there.
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const titleBill = (n: number, title = `Farm Act ${n}`) => ({
  type: 'hr',
  number: String(n),
  title,
  introducedDate: '2025-03-01',
  latestAction: { text: 'Referred to the House Committee on Agriculture.', actionDate: '2026-07-23' },
});
const titlePage = (bills: ReturnType<typeof titleBill>[], total = bills.length) => ({ congress: 119, total, listed: 20000, closest: total > 0, bills });

const main = () => screen.getByRole('heading', { level: 1, name: 'Search' });
const row = (name: string | RegExp) => screen.getByRole('link', { name }).closest('li')!;

describe('SearchView', () => {
  test('before a search: the title, a labelled field and button, then Other ways in', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="" congress={119} />);
    expect(main()).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Bill number, words in a title, or a member' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Search' })).toHaveClass('min-h-12!', 'py-2!'); // as tall as the field
    expect(screen.getByRole('heading', { name: 'Other ways in' })).toBeInTheDocument();
    for (const f of SEARCH_EXAMPLES) expect(screen.getByText(f.what)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 3684' })).toHaveAttribute('href', '/search?q=H.R.+3684');
    expect(screen.getByRole('link', { name: 'A bill page on congress.gov' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'every collection' })).toHaveAttribute('href', '/browse');
    expect(screen.queryByText(/Read as/)).toBeNull();
  });

  test('after a search the field keeps the query and does not take focus', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="Oregon" congress={119} />);
    expect(screen.getByRole('searchbox')).toHaveValue('Oregon');
    expect(screen.getByRole('searchbox')).not.toHaveFocus();
  });

  test('submitting searches for the typed text (and ignores a blank one)', async () => {
    const user = userEvent.setup();
    stub = stubFetch();
    const { navigator } = renderWithStore(<SearchView q="" congress={118} />);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(navigator.push).not.toHaveBeenCalled();
    await user.type(screen.getByRole('searchbox'), '  hr 1 {Enter}');
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/search?q=hr+1'));
  });

  test('a bill number with no Congress lists the recent Congresses, each looked up', async () => {
    const official = 'Something nobody has worded before.';
    let asked = 0;
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail()) },
      '/api/cg/bill/118/hr/1': { status: 404, body: { error: 'not found' } },
      '/api/cg/bill/117/hr/1': () => (asked++ ? { body: billEnvelope(billDetail({ congress: 117, title: 'Second try', laws: undefined, latestAction: undefined })) } : { status: 500, body: { error: 'boom' } }),
      '/api/cg/bill/116/hr/1': { body: billEnvelope(billDetail({ congress: 116, title: 'Unworded', laws: undefined, sponsors: undefined, latestAction: { actionDate: '2020-05-01', text: official } })) },
    });
    const user = userEvent.setup();
    const release = stub.hold();
    renderWithStore(<SearchView q="hr 1" congress={119} />);
    expect(screen.getByRole('heading', { name: 'H.R. 1 in recent Congresses' })).toBeInTheDocument();
    expect(screen.getAllByText('Loading details')).toHaveLength(4);
    expect(screen.getByText(/Read as/)).toHaveTextContent('Read as House bill 1. No Congress was given, so the 4 most recent up to the 119th are listed.');
    release();

    await screen.findByRole('link', { name: 'One Big Beautiful Bill Act' });
    const law = row('One Big Beautiful Bill Act');
    expect(law).toHaveTextContent('119th Congress, Jodey C. Arrington (R-TX)');
    expect(law).toHaveTextContent('It became law.Public Law 119-21');
    expect(law).toHaveTextContent('Jul 4, 2025');
    expect(await screen.findByText('No H.R. 1 in the 118th Congress')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /118th/ })).toBeNull();
    expect((await screen.findByText(official))).toHaveClass('line-clamp-2', 'tablet:line-clamp-3');

    const failed = row('H.R. 1 in the 117th Congress');
    expect(failed).toHaveTextContent('boom');
    await user.click(within(failed).getByRole('button', { name: 'Try again' }));
    // the button goes while the row loads: the keyboard stays on the row
    expect(await screen.findByRole('link', { name: 'Second try' })).toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toContainElement(screen.getByRole('link', { name: 'Second try' }));
  });

  test('on the demo key a bill number is linked without lookups', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="hr 1" congress={119} />, { config: { demoKey: true } });
    expect(screen.getAllByText('Details are skipped on the demo key.')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'H.R. 1 in the 116th Congress' })).toHaveAttribute('href', '/bill/116/hr/1');
    expect(stub.calls).toHaveLength(0);
  });

  test('a bill with its Congress opens directly', async () => {
    stub = stubFetch();
    const { navigator } = renderWithStore(<SearchView q="117 hr 3684" congress={119} />);
    expect(screen.getByText('Opening H.R. 3684…')).toBeInTheDocument();
    await waitFor(() => expect(navigator.replace).toHaveBeenCalledWith('/bill/117/hr/3684'));
  });

  test.each([
    ['S.Amdt. 2137', 'S.Amdt. 2137 in recent Congresses', 'Amendment in the 119th Congress', '/amendment/119/samdt/2137'],
    ['PN1272-5', 'Nominations', 'Nomination in the 119th Congress', '/nomination/119/1272-5'],
    ['Oregon', 'Members by state', 'Members from Oregon', '/members?state=OR'],
    ['roll 369', 'Senate roll calls', 'Senate roll call 369, 119th Congress, 2nd session', '/vote/senate/119/2/369'],
  ])('%s is listed with its link', (q, heading, title, href) => {
    stub = stubFetch();
    renderWithStore(<SearchView q={q} congress={119} />);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: title })).toHaveAttribute('href', href);
  });

  test('a congress.gov link we have no page for offers the original', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="https://www.congress.gov/some/unknown/page" congress={119} />);
    expect(screen.getByRole('status')).toHaveTextContent('This app has no page for that link.');
    expect(screen.getByRole('link', { name: 'Open it on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/some/unknown/page');
  });

  test('a name is matched against the Congress member list: one match', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem(), memberListItemHouse()]) } });
    const release = stub.hold();
    renderWithStore(<SearchView q="wyden" congress={119} />);
    expect(screen.getByText('Searching members of the 119th Congress…')).toBeInTheDocument();
    const region = screen.getAllByRole('status').find((x) => x.textContent === '')!;
    // empty, it stays in the accessibility tree
    expect(region).toHaveClass('empty:sr-only');
    expect(region).not.toHaveClass('empty:hidden');
    release();
    expect(await screen.findByText('1 member matches. Open the name to see the record.')).toBe(region);
    expect(screen.getByRole('heading', { name: 'Members of the 119th Congress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ron Wyden' })).toHaveAttribute('href', '/member/W000779');
    expect(row('Ron Wyden')).toHaveTextContent(/Senate.*Democrat.*Oregon/);
    expect(screen.queryByText('Jodey C. Arrington')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Browse all members' })).toBeNull();
  });

  test('several matches, and no party to write', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem({ name: 'Smith, A', bioguideId: 'S1', partyName: undefined, terms: undefined }), memberListItem({ name: 'Smith, B', bioguideId: 'S2' })]) } });
    renderWithStore(<SearchView q="smith" congress={119} />);
    expect(await screen.findByText('2 members match. Add a first name to narrow them.')).toBeInTheDocument();
    expect(row('A Smith')).not.toHaveTextContent('Democrat');
  });

  test('more than 30 matches are cut off with a link', async () => {
    const many = Array.from({ length: 35 }, (_, i) => memberListItem({ bioguideId: `M${String(i).padStart(6, '0')}`, name: `Smith, Person${i}` }));
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope(many) } });
    renderWithStore(<SearchView q="smith" congress={119} />);
    expect(await screen.findByText('35 members match. The first 30 are listed. Add a first name to narrow them.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse all members' })).toHaveAttribute('href', '/members');
  });

  test('no member matches', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) } });
    const release = stub.hold();
    renderWithStore(<SearchView q="zzzqqq" congress={119} />);
    // a live region is only announced if it is there before its words
    const region = screen.getAllByRole('status').find((x) => x.textContent === '')!;
    release();
    const words = await screen.findByText('No members match “zzzqqq”. Try a last name or a state.');
    expect(region).toBeInTheDocument();
    expect(region).toContainElement(words);
    expect(screen.getByRole('link', { name: 'Search congress.gov for “zzzqqq”' })).toBeInTheDocument();
  });

  test('a failed member list can be tried again', async () => {
    let asked = 0;
    stub = stubFetch({
      '/api/cg/member/congress/119': () => (asked++ ? { body: membersEnvelope([memberListItem()]) } : { status: 500, body: { error: 'members down' } }),
      '/api/search/bills/119': { body: titlePage([]) },
    });
    const user = userEvent.setup();
    renderWithStore(<SearchView q="wyden" congress={119} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('members down');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Ron Wyden' })).toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toContainElement(screen.getByRole('link', { name: 'Ron Wyden' }));
  });

  test('a Congress with no member list yet leads to the one before', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([]) } });
    renderWithStore(<SearchView q="wyden" congress={119} />);
    expect(await screen.findByRole('link', { name: /118th/ })).toBeInTheDocument();
  });

  test('the demo key cannot search names', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="wyden" congress={119} />, { config: { demoKey: true } });
    expect(screen.getByText('Searching members and bill titles needs a congress.gov API key.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse members by state' })).toHaveAttribute('href', '/members');
    expect(stub.calls).toHaveLength(0);
  });

  test('an unreadable query says nothing matches', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="%%%" congress={119} />);
    expect(screen.getByText('Nothing matches “%%%”. Try a record number, a name or a state.')).toBeInTheDocument();
    expect(screen.queryByText(/Read as/)).toBeNull();
  });
});

// The Congress picker's options are named "119th (2025–2027)".
const congressOption = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

describe('SearchView: the Congress picker', () => {
  test('sits under the search field, and typed text survives a change', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    stub = stubFetch();
    const { navigator, rerender } = renderWithStore(<SearchView q="" congress={now} />);
    const picker = screen.getByRole('button', { name: /Congress$/ });
    const box = screen.getByRole('searchbox');
    expect(screen.getByRole('search')).toContainElement(picker);
    expect(box.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.type(box, 'hr 1');
    await user.click(picker);
    await user.click(congressOption(now - 1));
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
    expect(navigator.push).toHaveBeenCalledTimes(1);
    // The page is keyed on q alone, so the new Congress arrives as a prop.
    rerender(<SearchView q="" congress={now - 1} />);
    expect(screen.getByRole('searchbox')).toHaveValue('hr 1');
  });
});

// Bill titles, under the members or in their place.
describe('SearchView: bill titles', () => {
  const TITLES = '/api/search/bills/119';
  const MEMBERS = '/api/cg/member/congress/119';
  const sponsored = { body: billEnvelope(billDetail({ sponsors: [{ firstName: 'Glenn', lastName: 'Thompson', party: 'R', state: 'PA' }] })) };
  const members = { body: membersEnvelope([memberListItem()]) };
  const scrolled = jest.fn();
  beforeEach(() => {
    Element.prototype.scrollIntoView = scrolled;
    scrolled.mockClear();
  });

  test('words only bills have: the count, the Congress, the rows and the link to all', async () => {
    const long = `To amend the Egg Products Inspection Act ${'to protect the sale of eggs '.repeat(12)}and for other purposes.`;
    stub = stubFetch({
      [TITLES]: { body: titlePage([titleBill(1), titleBill(2, long)], 185) },
      [MEMBERS]: members,
      '/api/cg/bill/119/hr/1': sponsored,
      // a bill with no sponsor
      '/api/cg/bill/119/hr/2': { body: billEnvelope(billDetail({ sponsors: [] })) },
    });
    renderWithStore(<SearchView q="farm" congress={119} />);
    expect(await screen.findByRole('heading', { name: '185 bills match' })).toBeInTheDocument();
    expect(screen.getByText('From the 119th Congress, newest first after the closest match.')).toBeInTheDocument();
    expect(await screen.findByText('Glenn Thompson (R-PA)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Farm Act 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(row('Farm Act 1')).toHaveTextContent(/H\.R\. 1.*committee.*Jul 23/i);
    // never cut
    expect(screen.getByRole('link', { name: long })).toBeInTheDocument();
    expect(row(long)).not.toHaveTextContent('Glenn');
    expect(screen.getByRole('link', { name: 'All 185 bills' })).toHaveAttribute('href', '/search?q=farm&show=titles');
    // a name no member has: nothing is said of members
    await waitFor(() => expect(screen.queryByText(/Read as/)).toBeNull());
    expect(screen.queryByText(/No members match/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Members of the 119th Congress' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  test('members first, without waiting for the bills', async () => {
    stub = stubFetch({ [TITLES]: { body: titlePage([titleBill(1, 'Wyden Post Office Act')]) }, [MEMBERS]: members, '/api/cg/bill/119/hr/1': sponsored });
    const release = stub.hold(TITLES);
    renderWithStore(<SearchView q="wyden" congress={119} />);
    const member = await screen.findByRole('link', { name: 'Ron Wyden' });
    expect(screen.getByText('Searching bill titles…')).toBeInTheDocument();
    release();
    const bill = await screen.findByRole('link', { name: 'Wyden Post Office Act' });
    expect(member.compareDocumentPosition(bill) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: '1 bill matches' })).toBeInTheDocument();
    expect(screen.getByText(/Read as/)).toBeInTheDocument();
  });

  test('members but no bill: the line and the Congress before, under them', async () => {
    stub = stubFetch({ [TITLES]: { body: titlePage([]) }, [MEMBERS]: members });
    renderWithStore(<SearchView q="wyden" congress={119} />);
    expect(await screen.findByText('No bill titles in the 119th Congress match “wyden”.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search the 118th Congress' })).toHaveAttribute('href', '/search?q=wyden&congress=118');
    expect(screen.queryByRole('link', { name: /Search congress.gov/ })).toBeNull();
  });

  test('neither: one message, with what to try', async () => {
    stub = stubFetch({ [TITLES]: { body: titlePage([]) }, [MEMBERS]: members });
    renderWithStore(<SearchView q="zzzqqq" congress={119} />);
    expect(await screen.findByText('Nothing matches “zzzqqq” in the 119th Congress. Try fewer words, a bill number or a member’s name.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search the 118th Congress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search congress.gov for “zzzqqq”' })).toBeInTheDocument();
    expect(screen.queryByText(/No members match|No bill titles/)).toBeNull();
  });

  test('a state name: its row, then the bills', async () => {
    stub = stubFetch({ [TITLES]: { body: titlePage([titleBill(1, 'Oregon Trail Act')]) }, '/api/cg/bill/119/hr/1': sponsored });
    renderWithStore(<SearchView q="Oregon" congress={119} />);
    const bill = await screen.findByRole('link', { name: 'Oregon Trail Act' });
    expect(screen.getByRole('link', { name: 'Members from Oregon' }).compareDocumentPosition(bill) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stub.callsTo(MEMBERS)).toHaveLength(0);
  });

  test('preparing: heard once, with the figures outside what is announced', async () => {
    let asked = 0;
    stub = stubFetch({ [TITLES]: () => ({ status: 202, body: { building: true, done: 250 * ++asked, total: 21054 } }) });
    renderWithStore(<SearchView q="clean air act 2026" congress={119} />);
    const words = 'Gathering bill titles for the 119th Congress. This can take up to a minute.';
    const first = await screen.findByText('250 of 21,054');
    const region = screen.getByText(words).closest('[role="status"]')!;
    expect(region).toHaveTextContent(words);
    expect(region).not.toContainElement(first);
    const text = region.textContent;
    expect(await screen.findByText('500 of 21,054', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(region.textContent).toBe(text);
    expect(screen.queryByText(/bills? match/)).toBeNull();
  });

  test('failed: the reason and a way to try again; the members stay', async () => {
    let down = true;
    stub = stubFetch({ [TITLES]: () => (down ? { status: 500, body: { error: 'titles down' } } : { body: titlePage([]) }), [MEMBERS]: members });
    const user = userEvent.setup();
    renderWithStore(<SearchView q="zzzqqq" congress={119} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Bill titles could not be searched. titles down');
    expect(await screen.findByText('No members match “zzzqqq”. Try a last name or a state.')).toBeInTheDocument();
    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/^Nothing matches “zzzqqq” in the 119th Congress/)).toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
  });

  test.each([
    ['wyden', 'Searching members and bill titles needs a congress.gov API key.', 'Browse members by state'],
    ['clean air act 2026', 'Searching bill titles needs a congress.gov API key.', 'Search congress.gov for “clean air act 2026”'],
    ['Oregon', 'Searching bill titles needs a congress.gov API key.', 'Members from Oregon'],
  ])('no key: one note for "%s"', (q, words, name) => {
    stub = stubFetch();
    renderWithStore(<SearchView q={q} congress={119} />, { config: { demoKey: true } });
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(screen.queryByText(/Searching members by name/)).toBeNull();
    expect(stub.calls).toHaveLength(0);
  });

  test('the full list: every match with the pager, and another page starts at its top', async () => {
    stub = stubFetch({
      [TITLES]: ({ query }) => ({ body: titlePage([titleBill(Number(query.get('offset')) + 1)], 120) }),
      [MEMBERS]: members,
      're:^/api/cg/bill/': sponsored,
    });
    const { rerender } = renderWithStore(<SearchView q="farm" congress={119} show="titles" offset={0} />);
    expect(await screen.findByRole('link', { name: 'Farm Act 1' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveTextContent('Page 1 of 3');
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/search?q=farm&show=titles&offset=50');
    expect(screen.queryByRole('link', { name: 'All 120 bills' })).toBeNull();
    expect(stub.callsTo(MEMBERS)).toHaveLength(0);

    const release = stub.hold(TITLES);
    const top = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: -900 } as DOMRect);
    rerender(<SearchView q="farm" congress={119} show="titles" offset={50} />);
    // the count and the pager stay, the other page's rows do not
    expect(screen.getByRole('heading', { name: '120 bills match' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Farm Act 1' })).toBeNull();
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toContainElement(screen.getByRole('heading', { name: '120 bills match' }));
    top.mockReturnValue({ top: 20 } as DOMRect);
    release();
    expect(await screen.findByRole('link', { name: 'Farm Act 51' })).toBeInTheDocument();
    rerender(<SearchView q="farm" congress={119} show="titles" offset={100} />);
    expect(scrolled).toHaveBeenCalledTimes(1);
    top.mockRestore();
  });

  test('a full list of nothing offers only the Congress before', async () => {
    stub = stubFetch({ [TITLES]: { body: titlePage([]) } });
    renderWithStore(<SearchView q="farm" congress={119} show="titles" />);
    expect(await screen.findByText('No bill titles in the 119th Congress match “farm”.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search the 118th Congress' })).toHaveAttribute('href', '/search?q=farm&congress=118&show=titles');
  });

  test('official wording stands where there is no sentence for it', async () => {
    const odd = { ...titleBill(1), latestAction: { text: 'Something nobody has worded before.', actionDate: '2026-07-23' } };
    stub = stubFetch({ [TITLES]: { body: titlePage([odd]) }, '/api/cg/bill/119/hr/1': sponsored });
    renderWithStore(<SearchView q="farm" congress={119} />);
    expect(await screen.findByText('Something nobody has worded before.')).toHaveClass('line-clamp-2');
  });

  // congress.gov's records, and so title search, start at the 93rd
  test('before the 93rd there are members only', async () => {
    stub = stubFetch({ '/api/cg/member/congress/92': members });
    renderWithStore(<SearchView q="wyden" congress={92} />);
    expect(await screen.findByRole('link', { name: 'Ron Wyden' })).toBeInTheDocument();
    expect(screen.queryByText(/bill titles/i)).toBeNull();
  });

  test('before the 93rd, without a key', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="wyden" congress={92} />, { config: { demoKey: true } });
    expect(screen.getByText('Searching members by name needs a congress.gov API key.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse members by state' })).toBeInTheDocument();
  });

  test('the 93rd has none before it', async () => {
    stub = stubFetch({ '/api/search/bills/93': { body: titlePage([]) }, '/api/cg/member/congress/93': members });
    renderWithStore(<SearchView q="zzzqqq" congress={93} />);
    expect(await screen.findByText(/^Nothing matches “zzzqqq” in the 93rd Congress/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Search the/ })).toBeNull();
  });
});
