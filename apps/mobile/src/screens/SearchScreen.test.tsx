import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Platform, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen, waitFor, act, within } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { SEARCH_EXAMPLES } from '@congress/core/views/search';
import { router, useLocalSearchParams } from 'expo-router';
import { SearchLinkNavigator } from '~/navigation';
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
    await fireEvent.changeText(screen.getByLabelText('Record number, member or state'), 'S. 5');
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
    expect(screen.getByText('Searching members by name needs a congress.gov API key.')).toBeTruthy();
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
    stub = stubFetch({ '/api/cg/member/congress/119': () => (asked++ ? { body: membersEnvelope([memberListItem()]) } : { status: 500, body: { error: 'down' } }) });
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
