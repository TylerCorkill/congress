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

const main = () => screen.getByRole('heading', { level: 1, name: 'Search' });
const row = (name: string | RegExp) => screen.getByRole('link', { name }).closest('li')!;

describe('SearchView', () => {
  test('before a search: the title, a labelled field and button, then Other ways in', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="" congress={119} />);
    expect(main()).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Record number, member or state' })).toHaveFocus();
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
    stub = stubFetch({ '/api/cg/member/congress/119': () => (asked++ ? { body: membersEnvelope([memberListItem()]) } : { status: 500, body: { error: 'members down' } }) });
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
    expect(screen.getByText('Searching members by name needs a congress.gov API key.')).toBeInTheDocument();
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
