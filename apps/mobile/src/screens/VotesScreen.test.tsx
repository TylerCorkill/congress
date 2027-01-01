import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, ScrollView, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteEnvelope, houseVoteListItem, houseVoteListItemAmendment, houseVoteListItemSparse, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember, senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { currentCongress } from '@congress/core/format';
import { parseVotesParams } from '@congress/core/routeParams';
import { VOTES_TEXT } from '@congress/core/views/votes';
import { VotesScreen } from './VotesScreen';

const C = currentCongress();

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const H = `/api/cg/house-vote/${C}`;
const params = (sp: Record<string, string> = {}) => {
  const { key: _key, ...p } = parseVotesParams({ congress: String(C), session: '2', ...sp });
  return p;
};
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);

const routes = () => ({
  [`${H}/2`]: { delay: 30, body: houseVotesEnvelope([houseVoteListItem(), houseVoteListItemAmendment(), houseVoteListItemSparse()].map((x) => ({ ...x, congress: C, sessionNumber: 2 }))) },
  [`${H}/2/190`]: { body: houseVoteEnvelope() },
  [`${H}/2/191`]: { body: { request: {} } },
  [`${H}/2/1`]: { status: 500, body: { error: 'x' } },
  [`/api/votes/senate/${C}/2`]: { body: senateVoteList() },
  [`/api/vote/senate/${C}/2/372`]: {
    body: rollCall({ members: [voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'R', vote: 'No' }), voteMember({ party: 'I', vote: 'Yes' }), voteMember({ party: 'R', vote: 'Not Voting' })] }),
  },
  [`/api/vote/senate/${C}/2/371`]: { status: 500, body: { error: 'x' } },
});

const rows = () => screen.queryAllByTestId('vote-row');
const labels = () => rows().map((r) => String(r.props.accessibilityLabel));
const openSheet = () => fireEvent.press(screen.getByTestId('filters-button'));
const loaded = () => screen.findAllByTestId('vote-row');

// The live region a text sits in, so that a screen reader hears it change.
const liveRegion = (text: string | RegExp) => {
  let at: ReturnType<typeof screen.getByText> | null = screen.getByText(text);
  while (at && !at.props.accessibilityLiveRegion) at = at.parent;
  return at?.props.accessibilityLiveRegion;
};

describe('VotesScreen', () => {
  test('lists House and Senate roll calls, the year so far and the links', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<VotesScreen {...params()} />);
    expect(screen.getByText('Loading roll calls…')).toBeTruthy();
    release();
    await loaded();
    expect(screen.getByText('Every recorded vote in the House and Senate, newest first.')).toBeTruthy();
    expect(screen.getByText('Latest votes')).toBeTruthy();
    expect(screen.getByText('House votes')).toBeTruthy();
    expect(screen.getByText('Senate votes')).toBeTruthy();
    expect(liveRegion(/^Showing \d+ of \d+ votes in the /)).toBe('polite');
    expect(screen.getByText(VOTES_TEXT.source)).toBeTruthy();
    await waitFor(() => expect(labels().some((l) => l.startsWith('House vote 190, '))).toBe(true));
    await fireEvent.press(rows()[0]);
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/(house-vote|vote\/senate)\//));
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
  });

  test("each row's title link reads the whole row, in the shared row's words", async () => {
    stub = stubFetch({
      ...routes(),
      [`/api/votes/senate/${C}/2`]: {
        body: senateVoteList({
          votes: [
            senateVoteListItem({ roll: 9, date: `${C === 119 ? 2025 : 2027}-12-11`, issue: 'PN12-3', title: 'Confirmation: A. Person, of Ohio, to be Judge', question: 'On the Nomination', result: 'Nomination Confirmed', yeas: 51, nays: 47 }),
          ],
        }),
      },
    });
    await renderWithStore(<VotesScreen {...params({ chamber: 'senate' })} />);
    await loaded();
    expect(labels()).toEqual(['Senate vote 9, Dec 11. A. Person, of Ohio, to be Judge. On the nomination, PN12-3. 51 yes, 47 no. Nomination Confirmed']);
    expect(screen.getByRole('link', { name: 'PN12-3' })).toBeTruthy();
  });

  test('a House detail that fails says so on its row and can be tried again', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<VotesScreen {...params()} />);
    expect((await screen.findAllByText(VOTES_TEXT.totalsFailed, { includeHiddenElements: true })).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText(VOTES_TEXT.failed(2))).toBeTruthy());
    const before = stub.calls.length;
    await fireEvent.press(screen.getByText(VOTES_TEXT.retry));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('the page filter narrows the page and says how many match, or that none do', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<VotesScreen {...params({ chamber: 'senate' })} />);
    const all = (await loaded()).length;
    const field = screen.getByLabelText(VOTES_TEXT.filterLabel);
    await fireEvent.changeText(field, 'senate vote 372');
    expect(rows()).toHaveLength(1);
    expect(rows().length).toBeLessThan(all);
    expect(screen.getByText(VOTES_TEXT.matches(1))).toBeTruthy();
    await fireEvent.changeText(field, 'zzzz');
    expect(rows()).toHaveLength(0);
    expect(screen.getByText(VOTES_TEXT.noMatches)).toBeTruthy();
  });

  test('a change of width goes back to the same part of the list', async () => {
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number, w: number, h: number) => void) => void> };
    let height = 4000;
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 600, 0, height));
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale: 1 } }));
    await sized(390);
    stub = stubFetch(routes());
    await renderWithStore(<VotesScreen {...params()} />);
    await loaded();
    // A quarter of the way down the list, then wide, where it is half as tall.
    const [scroller] = screen.container.queryAll((i) => typeof i.props.onScroll === 'function' && !!i.props.refreshControl);
    await fireEvent.scroll(scroller, { nativeEvent: { contentOffset: { x: 0, y: 1600 }, layoutMeasurement: { width: 390, height: 800 } } });
    proto.scrollTo.mockClear();
    height = 2000;
    await sized(820);
    await act(() => new Promise((done) => setTimeout(done, 200)));
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 1100, animated: false });
    await act(() => Dimensions.set({ window }));
  });

  test('the map waits for the button, then counts its votes', async () => {
    stub = stubFetch({ ...routes(), [`${H}/2`]: { body: houseVotesEnvelope([]) } });
    const release = stub.hold(`/api/vote/senate/${C}/2/372`);
    await renderWithStore(<VotesScreen {...params()} />);
    await loaded();
    expect(screen.getByText(VOTES_TEXT.mapText)).toBeTruthy();
    expect(screen.getByText(VOTES_TEXT.mapNote)).toBeTruthy();
    expect(screen.queryByTestId('chart:PartyMap')).toBeNull();
    expect(stub.calls.some((c) => c.url.includes('/api/vote/senate/'))).toBe(false);
    await fireEvent.press(screen.getByTestId('map-every-vote'));
    expect(liveRegion(VOTES_TEXT.mapProgress(0, 2))).toBe('polite');
    release();
    expect(await screen.findByTestId('chart:PartyMap')).toBeTruthy();
  });

  test('tapping a bar or a dot in the charts opens that roll call', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params()} />);
    await loaded();
    await fireEvent.press(await screen.findByTestId('chart:MarginBars'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/(house-vote|vote\/senate)\//));
    navigator.push.mockClear();
    await fireEvent.press(screen.getByTestId('map-every-vote'));
    await fireEvent.press(await screen.findByTestId('chart:PartyMap'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/(house-vote|vote\/senate)\//));
  });

  test('the chamber on the screen keeps the session, result and sort', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params({ result: 'passed', sort: 'margin' })} />);
    await screen.findByText(VOTES_TEXT.mapText);
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    const href = String(navigator.push.mock.calls.at(-1)![0]);
    for (const part of ['chamber=senate', 'session=2', 'result=passed', 'sort=margin']) expect(href).toContain(part);
  });

  test('"All" drops the chamber', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params({ chamber: 'house' })} />);
    await screen.findByText(VOTES_TEXT.mapText);
    await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
    expect(String(navigator.push.mock.calls.at(-1)![0])).not.toContain('chamber=');
  });

  test('the sheet sets session and clears the filters, keeping the chamber', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params({ chamber: 'house', result: 'passed' })} />);
    await screen.findByText(VOTES_TEXT.mapText);
    // the session and the result
    expect(screen.getByText('Filters (2)')).toBeTruthy();
    await openSheet();
    await fireEvent.press(screen.getByRole('radio', { name: '1st session' }));
    expect(String(navigator.push.mock.calls.at(-1)![0])).toContain('session=1');
    await fireEvent.press(screen.getByText('Clear filters'));
    expect(navigator.push).toHaveBeenLastCalledWith('/votes?chamber=house', { scroll: false });
    await tapAll(screen, fireEvent as never);
  });

  test('with nothing filtered there is nothing to clear', async () => {
    stub = stubFetch(routes());
    const { key: _key, ...p } = parseVotesParams({});
    await renderWithStore(<VotesScreen {...p} />);
    expect(screen.getByText('Filters')).toBeTruthy();
    await openSheet();
    expect(screen.queryByText('Clear filters')).toBeNull();
  });

  test('pages of 50 with a pager', async () => {
    const votes = Array.from({ length: 60 }, (_, i) => senateVoteListItem({ roll: i + 1 }));
    stub = stubFetch({ ...routes(), [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes }) } });
    const { navigator, rerender } = await renderWithStore(<VotesScreen {...params({ chamber: 'senate' })} />);
    expect(await loaded()).toHaveLength(50);
    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('offset=50'), { scroll: false });
    await rerender(<VotesScreen {...params({ chamber: 'senate', offset: '50' })} />);
    expect(rows()).toHaveLength(10);
  });

  test('both lists failing is reported', async () => {
    stub = stubFetch({ [`${H}/2`]: { status: 500, body: { error: 'x' } }, [`/api/votes/senate/${C}/2`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<VotesScreen {...params({ result: 'passed' })} />);
    expect(await screen.findByText('No roll calls loaded.')).toBeTruthy();
    expect(screen.getAllByText(/roll calls: /)).toHaveLength(2);
    expect(screen.queryByText('This year')).toBeNull();
  });

  test('House only, before the 115th Congress: says why, with no charts and nothing asked for', async () => {
    stub = stubFetch({});
    await renderWithStore(<VotesScreen {...params({ congress: '114', chamber: 'house' })} />);
    expect((await screen.findAllByText('House votes are available from the 115th Congress (2017) on.')).length).toBe(1);
    expect(screen.queryByText('Where the parties split')).toBeNull();
    expect(screen.queryByText('Margin of each vote')).toBeNull();
    expect(stub.calls).toEqual([]);
  });

  test('empty lists, and no tallies yet', async () => {
    stub = stubFetch({ [`${H}/2`]: { body: houseVotesEnvelope([]) }, [`/api/votes/senate/${C}/2`]: { body: { votes: [] } } });
    await renderWithStore(<VotesScreen {...params()} />);
    expect(await screen.findByText(/^No roll calls in the 2nd session of the \d+(st|nd|rd|th) Congress yet\.$/)).toBeTruthy();
    // nothing voted on: no chart sections to offer
    expect(screen.queryByText('Margin of each vote')).toBeNull();
  });

  test('a result filter that leaves nothing says nothing matches', async () => {
    stub = stubFetch({ ...routes(), [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [] }) }, [`${H}/2`]: { body: houseVotesEnvelope([{ ...houseVoteListItem({ congress: C, sessionNumber: 2 }), result: 'Passed' }]) } });
    await renderWithStore(<VotesScreen {...params({ result: 'failed' })} />);
    expect(await screen.findByText('No roll calls match.')).toBeTruthy();
  });

  test('margin sort says how far the tallies have got; loading every tally can be asked for', async () => {
    stub = stubFetch(routes());
    const release = stub.hold(`${H}/2/190`);
    await renderWithStore(<VotesScreen {...params({ sort: 'margin' })} />);
    expect(await screen.findByText(/^Loading House tallies to sort by margin: \d+ of 3\.$/)).toBeTruthy();
    expect(screen.getByText('Closest votes')).toBeTruthy();
    release();
  });

  test('"Load every House tally" asks once', async () => {
    const house = Array.from({ length: 60 }, (_, i) => houseVoteListItem({ rollCallNumber: i + 1, congress: C, sessionNumber: 2 }));
    const details = Object.fromEntries(house.slice(0, 55).map((h) => [`${H}/2/${h.rollCallNumber}`, { body: houseVoteEnvelope() }]));
    stub = stubFetch({ ...routes(), ...details, [`${H}/2`]: { body: houseVotesEnvelope(house) } });
    await renderWithStore(<VotesScreen {...params({ chamber: 'house' })} />);
    await fireEvent.press(await screen.findByText('Load every House tally'));
    expect(screen.queryByText('Load every House tally')).toBeNull();
  });

  test('tablet and demo key: the charts ask for a key; margin sort explains', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<VotesScreen {...params({ sort: 'margin' })} />, { config: { demoKey: true } });
    await loaded();
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
    expect(screen.getByText(/which the demo key can’t afford/)).toBeTruthy();
    expect(screen.queryByTestId('map-every-vote')).toBeNull();
    expect(screen.getAllByText(VOTES_TEXT.totalsNeedKey, { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });

  test('on the demo key with no tallies the margin chart asks for a key', async () => {
    stub = stubFetch(routes());
    // House tallies need each vote's detail, so there is nothing to chart
    await renderWithStore(<VotesScreen {...params({ chamber: 'house' })} />, { config: { demoKey: true } });
    await loaded();
    expect(screen.getAllByTestId('key-required')).toHaveLength(2);
  });
});

describe('VotesScreen: a change of session', () => {
  test('the map, the margin chart and the count\u2019s live region stay while it loads', async () => {
    stub = stubFetch(routes());
    const view = await renderWithStore(<VotesScreen {...params()} />);
    await loaded();
    const region = () => screen.root!.queryAll((n) => n.props.accessibilityLiveRegion === 'polite')[0];
    await fireEvent.press(screen.getByRole('button', { name: 'Hide chart' }));
    const release = stub.hold();
    await view.rerender(<VotesScreen {...params({ congress: '118', session: '2' })} />);
    expect(screen.getByText('Loading roll calls…')).toBeTruthy();
    expect(screen.getByText('Where the parties split')).toBeTruthy();
    expect(screen.getByText('Margin of each vote')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show chart' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Map every vote' }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(region()).toBeTruthy();
    release();
  });
});
