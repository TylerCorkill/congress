import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Platform, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen, waitFor, act, within } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { SEARCH_EXAMPLES } from '@congress/core/views/search';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SearchLinkNavigator } from '~/navigation';
import * as kit from './kit';
import { SearchScreen } from './SearchScreen';

let stub: FetchStub;
// The fixtures are the 119th Congress's: today is held there.
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const C = 119;
const official = 'Something nobody has worded before.';
const bills = () => ({
  [`/api/cg/bill/119/hr/1`]: { body: billEnvelope(billDetail()) },
  [`/api/cg/bill/118/hr/1`]: { status: 404, body: { error: 'not found' } },
  [`/api/cg/bill/117/hr/1`]: { status: 500, body: { error: 'boom' } },
  [`/api/cg/bill/116/hr/1`]: { body: billEnvelope(billDetail({ congress: 116, title: 'Unworded', laws: undefined, sponsors: undefined, latestAction: { actionDate: '2020-05-01', text: official } })) },
});
const members = (list = [memberListItem(), memberListItemSparse()]) => ({ '/api/cg/member/congress/119': { body: membersEnvelope(list) } });
const rows = () => screen.getAllByTestId('search-row');

const TITLES = '/api/search/bills/119';
const titleBill = (n: number, title = `Farm Act ${n}`, text = 'Referred to the House Committee on Agriculture.') => ({
  type: 'hr',
  number: String(n),
  title,
  introducedDate: '2025-03-01',
  latestAction: { text, actionDate: '2026-07-23' },
});
const titlePage = (bills: ReturnType<typeof titleBill>[], total = bills.length) => ({ congress: 119, total, listed: 20000, closest: total > 0, bills });
const titles = (bills: ReturnType<typeof titleBill>[], total?: number) => ({ [TITLES]: { body: titlePage(bills, total) } });
const sponsored = { body: billEnvelope(billDetail({ sponsors: [{ firstName: 'Glenn', lastName: 'Thompson', party: 'R', state: 'PA' }] })) };

describe('SearchScreen', () => {
  test('before a search: title, labelled field, Search, then Other ways in', async () => {
    stub = stubFetch();
    const { navigator } = await renderWithStore(<SearchScreen q="" congress={C} />);
    expect(screen.getByRole('header', { name: 'Search' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Other ways in' })).toBeTruthy();
    for (const f of SEARCH_EXAMPLES) expect(screen.getByText(f.what)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Search for hr3684'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('/search?q=hr3684'), undefined);
    await fireEvent.press(screen.getByText('every collection'));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse', undefined);
    await fireEvent.changeText(screen.getByLabelText('Bill number, words in a title, or a member'), 'S. 5');
    // As tall as the field beside it.
    expect(screen.getByTestId('search-go')).toHaveStyle({ minHeight: 48, paddingVertical: 8 });
    await fireEvent.press(screen.getByTestId('search-go'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('/search?q=S.+5'));
    await pressInAll(screen, fireEvent as never);
  });

  test('a bill with no Congress is looked up in the recent ones: found, missing, failed, unworded', async () => {
    stub = stubFetch(bills());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<SearchScreen q="hr 1" congress={C} />);
    expect(screen.getByRole('header', { name: 'H.R. 1 in recent Congresses' })).toBeTruthy();
    expect(screen.getAllByText('Loading details')).toHaveLength(4);
    release();
    expect(await screen.findByText('One Big Beautiful Bill Act')).toBeTruthy();
    expect(screen.getAllByText('It became law. Public Law 119-21').length).toBeGreaterThan(0);
    expect(await screen.findByText('No H.R. 1 in the 118th Congress')).toBeTruthy();
    expect(await screen.findByText(official)).toHaveProp('numberOfLines', 2);
    expect(await screen.findByText('boom')).toBeTruthy();
    expect(rows()).toHaveLength(4);
    await fireEvent.press(screen.getByRole('link', { name: 'One Big Beautiful Bill Act' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1');
    const calls = stub.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(calls));
  });

  test('a bill with its Congress opens directly', async () => {
    stub = stubFetch();
    const { navigator } = await renderWithStore(<SearchScreen q="117 hr 3684" congress={C} />);
    expect(screen.getByText('Opening H.R. 3684…')).toBeTruthy();
    expect(navigator.replace).toHaveBeenCalledWith('/bill/117/hr/3684');
  });

  test('under the record a link opened, it links to it rather than opening', async () => {
    stub = stubFetch();
    jest.mocked(useLocalSearchParams).mockReturnValue({ q: '117 hr 3684', from: '1' });
    const { navigator } = await renderWithStore(
      <SearchLinkNavigator>
        <SearchScreen q="117 hr 3684" congress={C} />
      </SearchLinkNavigator>,
    );
    // the record goes on top, in the Search tab
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(search)/bill/117/hr/3684');
    expect(navigator.replace).not.toHaveBeenCalled();
    expect(screen.queryByText('Opening H.R. 3684…')).toBeNull();
    await fireEvent.press(screen.getByTestId('search-direct'));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/117/hr/3684', undefined);
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  test('the demo key skips lookups and member search', async () => {
    stub = stubFetch();
    const bill = await renderWithStore(<SearchScreen q="hr 1" congress={C} />, { config: { demoKey: true } });
    expect(screen.getAllByText('Details are skipped on the demo key.')).toHaveLength(4);
    await bill.unmount();
    await renderWithStore(<SearchScreen q="Warren" congress={C} />, { config: { demoKey: true } });
    expect(screen.getByText('Searching members and bill titles needs a congress.gov API key.')).toBeTruthy();
    expect(screen.getByText('Browse members by state')).toBeTruthy();
    expect(stub.calls).toHaveLength(0);
  });

  test.each([
    ['S.Amdt. 2137', 'S.Amdt. 2137 in recent Congresses', '/amendment/119/samdt/2137'],
    ['PN1272-5', 'Nominations', '/nomination/119/1272-5'],
    ['Oregon', 'Members by state', '/members?state=OR'],
    ['roll 369', 'House roll calls', '/house-vote/119/2/369'],
  ])('%s is listed and opens', async (q, heading, href) => {
    stub = stubFetch();
    const { navigator } = await renderWithStore(<SearchScreen q={q} congress={C} />);
    expect(screen.getByRole('header', { name: heading })).toBeTruthy();
    const list = rows();
    await fireEvent.press(list[0]);
    expect(navigator.push).toHaveBeenLastCalledWith(href);
  });

  test('a link with no page, and a query nothing reads', async () => {
    stub = stubFetch();
    const external = await renderWithStore(<SearchScreen q="https://www.congress.gov/nothing-here" congress={C} />);
    expect(screen.getByText('This app has no page for that link.')).toBeTruthy();
    expect(screen.getByText('Open it on congress.gov')).toBeTruthy();
    await external.unmount();
    await renderWithStore(<SearchScreen q="???" congress={C} />);
    expect(screen.getByText('Nothing matches “???”. Try a record number, a name or a state.')).toBeTruthy();
    expect(screen.getByText('Search congress.gov for “???”')).toBeTruthy();
  });

  test('member names: one match is read out, with party in words', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    jest.replaceProperty(Platform, 'OS', 'ios');
    stub = stubFetch(members());
    const release = stub.hold();
    await renderWithStore(<SearchScreen q="Wyden" congress={C} />);
    expect(screen.getByText('Searching members of the 119th Congress…')).toBeTruthy();
    release();
    expect(await screen.findByText('1 member matches. Open the name to see the record.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Members of the 119th Congress' })).toBeTruthy();
    expect(screen.getByText('Democrat')).toBeTruthy();
    expect(said).toHaveBeenCalledWith('1 member matches. Open the name to see the record.');
  });

  test('a member with no chamber or party', async () => {
    stub = stubFetch(members());
    await renderWithStore(<SearchScreen q="Doe" congress={C} />);
    expect(await screen.findByText('Jane Doe')).toBeTruthy();
  });

  test('many matching members are capped at 30', async () => {
    const many = Array.from({ length: 35 }, (_, i) => memberListItem({ bioguideId: `Z${String(i).padStart(6, '0')}`, name: `Zed, Person ${i}` }));
    stub = stubFetch(members(many));
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1200, height: 800, scale: 2, fontScale: 1 } as ScaledSize);
    await renderWithStore(<SearchScreen q="Zed" congress={C} />);
    expect(await screen.findByText('35 members match. The first 30 are listed. Add a first name to narrow them.')).toBeTruthy();
    expect(rows()).toHaveLength(30);
    expect(screen.getByText('Browse all members')).toBeTruthy();
  });

  test('"no member matches" arrives in a live region that was there first (Android reads it)', async () => {
    stub = stubFetch(members());
    const release = stub.hold();
    await renderWithStore(<SearchScreen q="Nobodyatall" congress={C} />);
    const region = screen.getByTestId('member-news');
    expect(region.props.accessibilityLiveRegion).toBe('polite');
    await act(async () => release());
    expect(await within(region).findByText('No members match “Nobodyatall”. Try a last name or a state.')).toBeTruthy();
  });

  test('no member matches, a failed list with a retry, and no list yet', async () => {
    stub = stubFetch(members());
    const none = await renderWithStore(<SearchScreen q="Nobodyatall" congress={C} />);
    expect(await screen.findByText('No members match “Nobodyatall”. Try a last name or a state.')).toBeTruthy();
    await none.unmount();
    stub.restore();
    let asked = 0;
    stub = stubFetch({ ...titles([]), '/api/cg/member/congress/119': () => (asked++ ? { body: membersEnvelope([memberListItem()]) } : { status: 500, body: { error: 'down' } }) });
    const failed = await renderWithStore(<SearchScreen q="Wyden" congress={C} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Ron Wyden')).toBeTruthy();
    await failed.unmount();
    stub.restore();
    stub = stubFetch(members([]));
    await renderWithStore(<SearchScreen q="Wyden" congress={C} />);
    expect(await screen.findByText(/118th/)).toBeTruthy();
  });
});

// Bill titles, under the members or in their place: the cases of the web's SearchView.test.tsx.
describe('SearchScreen: bill titles', () => {
  const wyden = { ...members([memberListItem()]) };
  const said = () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    return jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  };
  const order = () => JSON.stringify(screen.toJSON());

  test('words only bills have: the count, the Congress, the rows and the link to all', async () => {
    const heard = said();
    const long = `To amend the Egg Products Inspection Act ${'to protect the sale of eggs '.repeat(12)}and for other purposes.`;
    stub = stubFetch({
      ...titles([titleBill(1), titleBill(2, long)], 185),
      ...wyden,
      '/api/cg/bill/119/hr/1': sponsored,
      // a bill with no sponsor
      '/api/cg/bill/119/hr/2': { body: billEnvelope(billDetail({ sponsors: [] })) },
    });
    const { navigator } = await renderWithStore(<SearchScreen q="farm" congress={C} />);
    expect(await screen.findByRole('header', { name: '185 bills match' })).toBeTruthy();
    expect(screen.getByText('From the 119th Congress, newest first after the closest match.')).toBeTruthy();
    expect(heard).toHaveBeenCalledWith('185 bills match');
    expect(screen.getByTestId('titles-news').props.accessibilityLiveRegion).toBe('polite');
    expect(await screen.findByText(/Glenn Thompson/)).toBeTruthy();
    expect(screen.getAllByText(/Glenn Thompson/)).toHaveLength(1);
    expect(rows()).toHaveLength(2);
    // a title is a link named by itself, never cut, and opens its bill
    expect(screen.getByRole('link', { name: long })).toBeTruthy();
    expect(screen.getByText(long)).not.toHaveProp('numberOfLines', 2);
    const first = screen.getByRole('link', { name: 'Farm Act 1' });
    expect(first).toHaveStyle({ minHeight: 44 });
    await fireEvent.press(first);
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1');
    // the full list is another screen, so Back returns here
    await fireEvent.press(screen.getByRole('link', { name: 'All 185 bills' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/search?q=farm&show=titles', undefined);
    // a name no member has: nothing is said of members, and no empty view is left for them
    await waitFor(() => expect(screen.queryByText(/Read as/)).toBeNull());
    expect(screen.queryByText(/No members match/)).toBeNull();
    expect(screen.queryByTestId('member-news')).toBeNull();
    expect(screen.queryByLabelText('Pages')).toBeNull();
  });

  test('members first, without waiting for the bills', async () => {
    stub = stubFetch({ ...titles([titleBill(1, 'Wyden Post Office Act')]), ...wyden, '/api/cg/bill/119/hr/1': sponsored });
    const release = stub.hold(TITLES);
    await renderWithStore(<SearchScreen q="wyden" congress={C} />);
    expect(await screen.findByRole('link', { name: 'Ron Wyden' })).toBeTruthy();
    expect(screen.getByText('Searching bill titles…')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByRole('link', { name: 'Wyden Post Office Act' })).toBeTruthy();
    expect(order().indexOf('Ron Wyden')).toBeLessThan(order().indexOf('Wyden Post Office Act'));
    expect(screen.getByRole('header', { name: '1 bill matches' })).toBeTruthy();
    expect(screen.getByText(/Read as/)).toBeTruthy();
  });

  test('members but no bill: the line and the Congress before, under them', async () => {
    stub = stubFetch({ ...titles([]), ...wyden });
    const { navigator } = await renderWithStore(<SearchScreen q="wyden" congress={C} />);
    expect(await screen.findByText('No bill titles in the 119th Congress match “wyden”.')).toBeTruthy();
    expect(screen.queryByText(/Search congress.gov/)).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Search the 118th Congress' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/search?q=wyden&congress=118', { scroll: false });
  });

  test('neither: one message, with what to try', async () => {
    const heard = said();
    const words = 'Nothing matches “zzzqqq” in the 119th Congress. Try fewer words, a bill number or a member’s name.';
    stub = stubFetch({ ...titles([]), ...wyden });
    await renderWithStore(<SearchScreen q="zzzqqq" congress={C} />);
    expect(await screen.findByText(words)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('member-news')).toBeNull());
    expect(heard).toHaveBeenCalledWith(words);
    expect(screen.getByRole('link', { name: 'Search the 118th Congress' })).toBeTruthy();
    expect(screen.getByText('Search congress.gov for “zzzqqq”')).toBeTruthy();
    expect(screen.queryByText(/No members match|No bill titles/)).toBeNull();
  });

  test('a state name: its row, then the bills', async () => {
    stub = stubFetch({ ...titles([titleBill(1, 'Oregon Trail Act')]), '/api/cg/bill/119/hr/1': sponsored });
    await renderWithStore(<SearchScreen q="Oregon" congress={C} />);
    expect(await screen.findByRole('link', { name: 'Oregon Trail Act' })).toBeTruthy();
    expect(order().indexOf('Members from Oregon')).toBeLessThan(order().indexOf('Oregon Trail Act'));
    expect(stub.callsTo('/api/cg/member/congress/119')).toHaveLength(0);
  });

  test('preparing: the figures are outside what is announced, and leaving the screen stops the asking', async () => {
    let shown: (() => unknown) | undefined;
    jest.mocked(useFocusEffect).mockImplementation((effect) => void (shown = effect as () => unknown));
    stub = stubFetch({ [TITLES]: { status: 202, body: { building: true, done: 250, total: 21054 } } });
    await renderWithStore(<SearchScreen q="clean air act 2026" congress={C} />);
    expect(await screen.findByText('250 of 21,054')).toBeTruthy();
    const region = screen.getByTestId('titles-news');
    expect(within(region).getByText('Gathering bill titles for the 119th Congress. This can take up to a minute.')).toBeTruthy();
    expect(within(region).queryByText('250 of 21,054')).toBeNull();
    // another screen opens over this one
    let leave: unknown;
    await act(async () => void (leave = shown!()));
    await act(async () => (leave as () => void)());
    const asked = stub.callsTo(TITLES).length;
    await act(() => new Promise<void>((done) => setTimeout(done, 2500)));
    expect(stub.callsTo(TITLES)).toHaveLength(asked);
    // what had arrived stays, and coming back asks again
    expect(screen.getByText(/^Gathering bill titles|^Searching bill titles/)).toBeTruthy();
    await act(async () => void shown!());
    await waitFor(() => expect(stub.callsTo(TITLES).length).toBeGreaterThan(asked));
    jest.mocked(useFocusEffect).mockReset();
  });

  test('failed: the reason and a way to try again; the members stay', async () => {
    let down = true;
    stub = stubFetch({ [TITLES]: () => (down ? { status: 500, body: { error: 'titles down' } } : { body: titlePage([]) }), ...wyden });
    await renderWithStore(<SearchScreen q="zzzqqq" congress={C} />);
    expect(await screen.findByText('Bill titles could not be searched. titles down')).toBeTruthy();
    // no answer from the bills, so the members say what they found
    expect(await screen.findByText('No members match “zzzqqq”. Try a last name or a state.')).toBeTruthy();
    // empty, the live region gives back its gap
    expect(screen.getByTestId('titles-news')).toHaveStyle({ marginBottom: -20 });
    down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/^Nothing matches “zzzqqq” in the 119th Congress/)).toBeTruthy();
    expect(screen.getByTestId('titles-news')).toHaveStyle({ marginBottom: 0 });
  });

  test.each([
    ['wyden', 'Searching members and bill titles needs a congress.gov API key.', 'Browse members by state'],
    ['clean air act 2026', 'Searching bill titles needs a congress.gov API key.', 'Search congress.gov for “clean air act 2026”'],
    ['Oregon', 'Searching bill titles needs a congress.gov API key.', 'Members from Oregon'],
  ])('no key: one note for "%s"', async (q, words, link) => {
    stub = stubFetch();
    await renderWithStore(<SearchScreen q={q} congress={C} />, { config: { demoKey: true } });
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText(link)).toBeTruthy();
    expect(screen.queryByText(/Searching members by name/)).toBeNull();
    expect(stub.calls).toHaveLength(0);
  });

  test('before the 93rd there are members only, and without a key their own note', async () => {
    stub = stubFetch();
    await renderWithStore(<SearchScreen q="wyden" congress={92} />, { config: { demoKey: true } });
    expect(screen.getByText('Searching members by name needs a congress.gov API key.')).toBeTruthy();
    expect(screen.getByText('Browse members by state')).toBeTruthy();
  });

  test('the 93rd has none before it', async () => {
    stub = stubFetch({ '/api/search/bills/93': { body: titlePage([]) }, '/api/cg/member/congress/93': { body: membersEnvelope([memberListItem()]) } });
    await renderWithStore(<SearchScreen q="zzzqqq" congress={93} />);
    expect(await screen.findByText(/^Nothing matches “zzzqqq” in the 93rd Congress/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Search the/ })).toBeNull();
  });

  test('before the 93rd, with a key, members are matched and no titles asked', async () => {
    stub = stubFetch({ '/api/cg/member/congress/92': { body: membersEnvelope([memberListItem()]) } });
    await renderWithStore(<SearchScreen q="wyden" congress={92} />);
    expect(await screen.findByRole('link', { name: 'Ron Wyden' })).toBeTruthy();
    expect(screen.queryByText(/bill titles/i)).toBeNull();
  });

  test('a Congress with no member list yet already leads back, so the bills do not offer it again', async () => {
    stub = stubFetch({ ...titles([]), ...members([]) });
    await renderWithStore(<SearchScreen q="wyden" congress={C} />);
    expect(await screen.findByText('No bill titles in the 119th Congress match “wyden”.')).toBeTruthy();
    expect(await screen.findAllByText(/118th/)).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'Search the 118th Congress' })).toBeNull();
  });

  test('the full list: every match with the pager, and another page starts at its top', async () => {
    const scrollTo = jest.fn();
    jest.spyOn(kit, 'useScrollTo').mockReturnValue(scrollTo);
    stub = stubFetch({
      [TITLES]: ({ query }: { query: URLSearchParams }) => ({ body: titlePage([titleBill(Number(query.get('offset')) + 1)], 120) }),
      're:^/api/cg/bill/': sponsored,
    });
    const { rerender, navigator } = await renderWithStore(<SearchScreen q="farm" congress={C} show="titles" offset={0} />);
    expect(await screen.findByRole('link', { name: 'Farm Act 1' })).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'All 120 bills' })).toBeNull();
    expect(stub.callsTo('/api/cg/member/congress/119')).toHaveLength(0);
    // in place, so Back leaves the list rather than paging back through it
    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/search?q=farm&show=titles&offset=50', { scroll: false });
    expect(scrollTo).not.toHaveBeenCalled();

    const release = stub.hold(TITLES);
    await rerender(<SearchScreen q="farm" congress={C} show="titles" offset={50} />);
    // the count and the pager stay, the other page's rows do not
    expect(screen.getByRole('header', { name: '120 bills match' })).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Farm Act 1' })).toBeNull();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await act(async () => release());
    expect(await screen.findByRole('link', { name: 'Farm Act 51' })).toBeTruthy();
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();
  });

  test('a full list of nothing offers only the Congress before', async () => {
    stub = stubFetch(titles([]));
    const { navigator } = await renderWithStore(<SearchScreen q="farm" congress={C} show="titles" />);
    expect(await screen.findByText('No bill titles in the 119th Congress match “farm”.')).toBeTruthy();
    expect(screen.queryByText(/Search congress.gov/)).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Search the 118th Congress' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/search?q=farm&congress=118&show=titles', { scroll: false });
  });

  test.each([
    [390, 2],
    [800, 3],
  ])('official wording stands where there is no sentence for it (%s wide)', async (width, lines) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 2, fontScale: 1 } as ScaledSize);
    const official = 'Something nobody has worded before.';
    stub = stubFetch({ ...titles([titleBill(1, 'Odd Act', official)]), '/api/cg/bill/119/hr/1': { body: billEnvelope(billDetail({ laws: undefined })) } });
    await renderWithStore(<SearchScreen q="farm" congress={C} />);
    expect(await screen.findByText(official)).toHaveProp('numberOfLines', lines);
  });
});
