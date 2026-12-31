import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import { SearchScreen } from './SearchScreen';

const C = currentCongress();

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);

const routes = () => ({
  [`/api/cg/bill/${C}/hr/3684`]: { body: billEnvelope(billDetail({ number: '3684' })) },
  [`/api/cg/bill/${C - 1}/hr/3684`]: { status: 404, body: { error: 'not found' } },
  [`/api/cg/bill/${C - 2}/hr/3684`]: { delay: 60, body: billEnvelope(billDetail({ number: '3684' })) },
  [`/api/cg/bill/${C - 3}/hr/3684`]: { status: 500, body: { error: 'boom' } },
  [`/api/cg/member/congress/${C}`]: { body: membersEnvelope([memberListItem(), memberListItemHouse(), memberListItemSparse()]) },
});

describe('SearchScreen', () => {
  test('an empty query shows the examples, which search when tapped', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<SearchScreen q="" congress={C} />);
    expect(screen.getByText('What you can type')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Search for hr3684'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/search?q=hr3684'), undefined);
    await fireEvent.press(screen.getByLabelText('Search for https://www.congress.gov/bill/…'));
    await fireEvent.changeText(screen.getByLabelText('Go to a record'), 'S. 5');
    await fireEvent.press(screen.getByTestId('search-go'));
    await pressInAll(screen, fireEvent as never);
  });

  test('a bill with no Congress is looked up in the recent ones: found, missing, loading, failed', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<SearchScreen q="hr3684" congress={C} />);
    expect(screen.getByText(/Read as/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('search-row').length).toBeGreaterThan(3));
    expect(await screen.findByText(new RegExp(`No H.R. 3684 in the`))).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Looking up/)).toBeNull(), { timeout: 2000 });
    await tapAll(screen, fireEvent as never);
  });

  test('a bill with its Congress opens directly', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<SearchScreen q="117 hr 3684" congress={C} />);
    expect(screen.getByText(/Opening/)).toBeTruthy();
    expect(navigator.replace).toHaveBeenCalledWith('/bill/117/hr/3684');
  });

  test('the demo key skips lookups and member search', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<SearchScreen q="hr3684" congress={C} />, { config: { demoKey: true } });
    expect(screen.getAllByText('Details are skipped on the demo key.').length).toBeGreaterThan(0);
    await renderWithStore(<SearchScreen q="Warren" congress={C} />, { config: { demoKey: true } });
    expect(screen.getByText(/needs a congress.gov API key/)).toBeTruthy();
  });

  test('every example query reads as something', async () => {
    stub = stubFetch(routes());
    for (const q of ['S.Amdt. 2137', 'PN1272-5', 'Treaty Doc. 117-1', 'Roll 369', 'Senate vote 314', 'Oregon', 'https://www.congress.gov/bill/117th-congress/house-bill/3684', 'https://www.congress.gov/nothing-here']) {
      const { unmount } = await renderWithStore(<SearchScreen q={q} congress={C} />);
      expect(screen.getByText(/Go to a record/)).toBeTruthy();
      await tapAll(screen, fireEvent as never);
      await unmount();
    }
  });

  test('a roll call number in a past Congress is offered in both chambers and both sessions', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<SearchScreen q="roll 369" congress={C - 1} />);
    expect(screen.getAllByText(/2nd sess\./).length).toBe(2);
    expect(screen.getAllByText(/1st sess\./).length).toBe(2);
    await fireEvent.press(screen.getAllByTestId('search-row')[0]);
    expect(navigator.push).toHaveBeenCalledWith(`/house-vote/${C - 1}/1/369`, undefined);
  });

  test('a bill with no title is listed by its number; a member with no chamber has no lead', async () => {
    stub = stubFetch({
      ...routes(),
      [`/api/cg/bill/${C}/hr/3684`]: { body: billEnvelope(billDetail({ number: '3684', title: '', latestAction: undefined, laws: undefined } as never)) },
    });
    await renderWithStore(<SearchScreen q="hr3684" congress={C} />);
    expect((await screen.findAllByText(`H.R. 3684`)).length).toBeGreaterThan(0);
    await renderWithStore(<SearchScreen q="Doe" congress={C} />);
    expect(await screen.findByText('Jane Doe')).toBeTruthy();
  });

  test('a bill result gives the status sentence, and a law its number after it', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<SearchScreen q="hr3684" congress={C} />);
    const row = await screen.findByLabelText(/It became law/);
    const b = billDetail({ number: '3684' });
    expect(row.props.accessibilityLabel).toMatch(new RegExp(`H\\.R\\. 3684: ${b.title}\\. It became law\\. .*\\(.*\\)\\. Public Law 119-21\\. `));
    expect(screen.getAllByText(/ · It became law\. · Public Law 119-21 · /).length).toBeGreaterThan(0);
    expect(screen.queryByText('Became law')).toBeNull();
  });

  test('a tablet puts the Congress beside the result, and above it at large text', async () => {
    stub = stubFetch(routes());
    for (const [fontScale, flexDirection] of [[1, 'row'], [2, 'column']] as const) {
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale } as ScaledSize);
      const r = await renderWithStore(<SearchScreen q="hr3684" congress={C} />);
      expect(await screen.findByLabelText(/It became law/)).toHaveStyle({ flexDirection });
      await r.unmount();
    }
  });

  test('member names: matches, none, error', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<SearchScreen q="Wyden" congress={C} />);
    expect(await screen.findByText(/Members ·/)).toBeTruthy();
    await renderWithStore(<SearchScreen q="Nobodyatall" congress={C} />);
    expect(await screen.findByText(/No members of the/)).toBeTruthy();
    stub.restore();
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<SearchScreen q="Wyden" congress={C} />);
    await waitFor(() => expect(screen.queryByText(/Searching members/)).toBeNull());
    expect(screen.queryByText(/Members ·/)).toBeNull();
  });

  test('many matching members are capped at 30', async () => {
    const many = Array.from({ length: 35 }, (_, i) => memberListItem({ bioguideId: `Z${String(i).padStart(6, '0')}`, name: `Zed, Person ${i}` }));
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(many) } });
    wide();
    await renderWithStore(<SearchScreen q="Zed" congress={C} />);
    expect(await screen.findByText(/Showing 30 of 35/)).toBeTruthy();
  });

  test('no reading at all', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<SearchScreen q="???" congress={C} />);
    expect(await screen.findByText(/Nothing here matches/)).toBeTruthy();
  });
});
