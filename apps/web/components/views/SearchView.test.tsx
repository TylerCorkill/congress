import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import { SearchView } from './SearchView';

let stub: FetchStub;
// The fixtures are the 119th Congress's: today is held there.
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

describe('SearchView', () => {
  test('an empty search shows the form and the examples', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="" congress={119} />);
    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What you can type' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 3684' })).toHaveAttribute('href', '/search?q=H.R.+3684');
    expect(screen.getByRole('link', { name: 'https://www.congress.gov/bill/…' })).toBeInTheDocument();
    expect(screen.queryByText(/Read as/)).toBeNull();
  });

  test('submitting searches for the typed text (and ignores a blank one)', async () => {
    const user = userEvent.setup();
    stub = stubFetch();
    const { navigator } = renderWithStore(<SearchView q="" congress={118} />);
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(navigator.push).not.toHaveBeenCalled();
    await user.type(screen.getByRole('searchbox'), '  hr 1 {Enter}');
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/search?q=hr+1'));
  });

  test('a bill number with no Congress lists the recent Congresses, each looked up', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail()) },
      '/api/cg/bill/118/hr/1': { status: 404, body: { error: 'not found' } },
      '/api/cg/bill/117/hr/1': { status: 500, body: { error: 'boom' } },
    });
    renderWithStore(<SearchView q="hr 1" congress={119} />);
    expect(screen.getByText(/Read as/)).toBeInTheDocument();
    expect(screen.getByText(/most recent Congresses up to the 119th/)).toBeInTheDocument();
    expect(await screen.findByText('One Big Beautiful Bill Act')).toBeInTheDocument();
    expect(screen.getByText(/Arrington/)).toBeInTheDocument();
    expect(await screen.findByText('No H.R. 1 in the 118th Congress')).toBeInTheDocument();
    expect(await screen.findByText(/boom|500/)).toBeInTheDocument();
    expect(screen.getAllByText(/Looking up H.R. 1…|H.R. 1 in the/).length).toBeGreaterThan(0);
  });

  test('a found bill says what happened in words; a law keeps its number', async () => {
    const official = 'Something nobody has worded before.';
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail()) },
      '/api/cg/bill/118/hr/1': { body: billEnvelope(billDetail({ congress: 118, title: 'Unworded', laws: undefined, sponsors: undefined, latestAction: { actionDate: '2024-05-01', text: official } })) },
      '/api/cg/bill/117/hr/1': { body: billEnvelope(billDetail({ congress: 117, title: 'Quiet', laws: undefined, sponsors: undefined, introducedDate: undefined, latestAction: undefined })) },
    });
    renderWithStore(<SearchView q="hr 1" congress={119} />);
    const law = await screen.findByRole('link', { name: /One Big Beautiful Bill Act/ });
    expect(law).toHaveTextContent('It became law. · Public Law 119-21 · Jul 4, 2025');
    expect(law).not.toHaveTextContent('Became');
    const other = await screen.findByRole('link', { name: /Unworded/ });
    expect(within(other).getByText(official)).toHaveClass('line-clamp-2', 'md:line-clamp-3');
    expect(other).toHaveTextContent(`${official}May 1, 2024`);
    expect(await screen.findByRole('link', { name: /Quiet/ })).toHaveTextContent(/^117thQuiet$/);
  });

  test('a bill found without a title is named by its number', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetailSparse({ title: undefined })) },
      '/api/cg/bill/118/hr/1': { status: 404, body: { error: 'nf' } },
    });
    renderWithStore(<SearchView q="hr 1" congress={119} />);
    expect(await screen.findByText('H.R. 1', { selector: 'span' })).toBeInTheDocument();
  });

  test('a roll call with no Congress is listed for both sessions', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="Roll 369" congress={118} />, { config: { demoKey: true } });
    expect(screen.getAllByText(/1st sess\./).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/2nd sess\./).length).toBeGreaterThan(0);
  });

  test('on the demo key a bill number is linked without lookups', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="hr 1" congress={119} />, { config: { demoKey: true } });
    expect(screen.getAllByText('Details are skipped on the demo key.')).toHaveLength(4);
    expect(stub.calls).toHaveLength(0);
  });

  test('a bill with its Congress opens directly', async () => {
    stub = stubFetch();
    const { navigator } = renderWithStore(<SearchView q="117 hr 3684" congress={119} />);
    expect(screen.getByText(/Opening/)).toBeInTheDocument();
    await waitFor(() => expect(navigator.replace).toHaveBeenCalledWith('/bill/117/hr/3684'));
  });

  test('amendments, nominations, treaties, roll calls and states are listed with links', () => {
    stub = stubFetch();
    const { unmount } = renderWithStore(<SearchView q="S.Amdt. 2137" congress={119} />);
    expect(screen.getAllByRole('link', { name: /S\.Amdt\. 2137 in the \d+th Congress/ }).length).toBeGreaterThan(0);
    unmount();

    for (const [q, title] of [
      ['Oregon', 'Members by state'],
      ['Roll 369', /roll calls/],
      ['PN1272-5', 'Nominations'],
      ['Treaty Doc. 117-1', 'Treaties'],
    ] as const) {
      const r = renderWithStore(<SearchView q={q} congress={119} />, { config: { demoKey: true } });
      if (typeof title === 'string') expect(screen.queryAllByText(title).length + screen.queryAllByText(/Opening/).length).toBeGreaterThan(0);
      else expect(screen.queryAllByText(title).length + screen.queryAllByText(/Opening/).length).toBeGreaterThan(0);
      r.unmount();
    }
  });

  test('a congress.gov link we have no page for offers the original', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="https://www.congress.gov/some/unknown/page" congress={119} />);
    expect(screen.getByText('This app has no page for that link.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open it on congress.gov ↗' })).toHaveAttribute('href', 'https://www.congress.gov/some/unknown/page');
  });

  test('a name is matched against the Congress member list', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem(), memberListItemHouse()]) } });
    renderWithStore(<SearchView q="wyden" congress={119} />);
    expect(screen.getByText('Searching members of the 119th Congress…')).toBeInTheDocument();
    expect(await screen.findByText('Ron Wyden')).toBeInTheDocument();
    expect(screen.queryByText('Jodey C. Arrington')).toBeNull();
    expect(screen.getByRole('link', { name: /Ron Wyden/ })).toHaveAttribute('href', '/member/W000779');
  });

  test('more than 30 matches are cut off with a link', async () => {
    const many = Array.from({ length: 35 }, (_, i) => memberListItem({ bioguideId: `M${String(i).padStart(6, '0')}`, name: `Smith, Person${i}` }));
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope(many) } });
    renderWithStore(<SearchView q="smith" congress={119} />);
    expect(await screen.findByText(/Showing 30 of 35/)).toBeInTheDocument();
  });

  test('no member matches, a failed member list, and the demo-key notice', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) } });
    const { unmount } = renderWithStore(<SearchView q="zzzqqq" congress={119} />);
    expect(await screen.findByText(/No members of the 119th Congress match/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Search congress.gov for/ })).toBeInTheDocument();
    unmount();
    stub.restore();

    stub = stubFetch({ '/api/cg/member/congress/119': { status: 500, body: { error: 'members down' } } });
    const failed = renderWithStore(<SearchView q="zzzqqq" congress={119} />);
    expect(await screen.findByText(/members down|500/)).toBeInTheDocument();
    failed.unmount();

    renderWithStore(<SearchView q="zzzqqq" congress={119} />, { config: { demoKey: true } });
    expect(screen.getByText(/Searching members by name needs a congress.gov API key/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse members by state' })).toHaveAttribute('href', '/members');
  });

  test('an unreadable query says nothing matches', () => {
    stub = stubFetch();
    renderWithStore(<SearchView q="%%%" congress={119} />);
    expect(screen.getByText(/Nothing here matches/)).toBeInTheDocument();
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
