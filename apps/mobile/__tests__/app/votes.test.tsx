import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { houseVoteEnvelope, houseVoteListItem, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';

// The Votes screen over the real Expo Router: deep links, filters that change the screen's
// params in place, and rows that stay put while other votes' details arrive.
jest.unmock('expo-router');
jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));
// Every VoteListRow draws one title, so counting titles counts rows drawn.
jest.mock('../../../../packages/ui/src/RecordList.native', () => {
  const actual = jest.requireActual<typeof import('../../../../packages/ui/src/RecordList.native')>('../../../../packages/ui/src/RecordList.native');
  return { ...actual, RowTitle: jest.fn(actual.RowTitle) };
});

import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Provider } from 'react-redux';
import { makeStore } from '@congress/core/store';
import { RowTitle } from '../../../../packages/ui/src/RecordList.native';
import { ExpoNavigatorProvider } from '~/navigation';
import VotesRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/votes';

// The fixtures' Congress; the date is held there.
const C = 119;
const H = `/api/cg/house-vote/${C}`;

let stub: FetchStub;
beforeEach(() => {
  holdDate();
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 } as ScaledSize);
});
afterEach(() => {
  stub.restore();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const house = (session: number, rolls: number[]) => houseVotesEnvelope(rolls.map((roll) => houseVoteListItem({ congress: C, sessionNumber: session, rollCallNumber: roll })));
const senate = Array.from({ length: 60 }, (_, i) => senateVoteListItem({ roll: i + 1, date: '2025-01-15', result: i % 2 ? 'Rejected' : 'Confirmed', yeas: 50 + (i % 40), nays: 10 }));
const routes = () => ({
  [`${H}/1`]: { body: house(1, [3]) },
  [`${H}/2`]: { body: house(2, [190, 191]) },
  [`${H}/2/190`]: { body: houseVoteEnvelope() },
  [`${H}/2/191`]: { body: houseVoteEnvelope() },
  [`/api/votes/senate/${C}/1`]: { body: senateVoteList({ votes: senate.slice(0, 2) }) },
  [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: senate }) },
});
const wait = (ms = 0) => act(async () => jest.advanceTimersByTime(ms));
const rows = () => screen.getAllByTestId('vote-row');
const numbers = () => rows().map((r) => String(r.props.accessibilityLabel).split(',')[0]);

async function open(url: string, prepare?: () => void) {
  stub = stubFetch(routes());
  prepare?.();
  const store = makeStore({ config: { demoKey: false } });
  const Layout = () => (
    <Provider store={store}>
      <ExpoNavigatorProvider>
        <Stack />
      </ExpoNavigatorProvider>
    </Provider>
  );
  const routed = await renderRouter({ _layout: Layout, index: () => null, votes: VotesRoute }, { initialUrl: '/' });
  await act(async () => router.push(url));
  await screen.findAllByTestId('vote-row');
  await wait(1000);
  return routed;
}

describe('Votes on the router', () => {
  test.each<[string, (all: string[]) => void]>([
    ['/votes', (n) => expect(n).toHaveLength(50)],
    ['/votes?chamber=house', (n) => expect(n).toEqual(['House vote 191', 'House vote 190'])],
    ['/votes?chamber=senate', (n) => expect(n.every((x) => x.startsWith('Senate'))).toBe(true)],
    [`/votes?congress=${C}&chamber=senate`, (n) => expect(n).toHaveLength(50)],
    ['/votes?session=1', (n) => expect([...n].sort()).toEqual(['House vote 3', 'Senate vote 1', 'Senate vote 2'])],
    ['/votes?chamber=senate&result=failed', (n) => expect(n).toHaveLength(30)],
    ['/votes?chamber=senate&result=passed', (n) => expect(n).toHaveLength(30)],
    ['/votes?chamber=senate&sort=margin', (n) => expect(n.slice(0, 2)).toEqual(['Senate vote 41', 'Senate vote 1'])],
    ['/votes?chamber=senate&offset=50', (n) => expect(n).toHaveLength(10)],
  ])('a deep link to %s', async (url, check) => {
    await open(url);
    check(numbers());
  });

  test('choosing a chamber and paging keep the screen and what was typed', async () => {
    const routed = await open('/votes?result=passed&sort=margin');
    const field = screen.getByLabelText('Filter this page');
    await fireEvent.changeText(field, 'vote');
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    await wait(1000);
    expect(routed.getSearchParams()).toMatchObject({ chamber: 'senate', result: 'passed', sort: 'margin' });
    expect(screen.getByLabelText('Filter this page')).toBe(field);
    expect(field.props.value).toBe('vote');
    await act(async () => router.back());
    await wait();
    expect(routed.getPathname()).toBe('/');
  });

  test('rows already drawn are not drawn again when other votes’ details arrive', async () => {
    let release = () => {};
    await open('/votes', () => (release = stub.hold(`${H}/2/191`)));
    const draws = (title: RegExp) => jest.mocked(RowTitle).mock.calls.filter(([p]) => title.test(String(p.label))).length;
    const settled = /^Senate vote 60,/;
    const before = draws(settled);
    const waiting = draws(/^House vote 191,/);
    expect(before).toBeGreaterThan(0);
    release();
    await waitFor(() => expect(draws(/^House vote 191,/)).toBeGreaterThan(waiting));
    await wait(2000);
    expect(draws(settled)).toBe(before);
  });
});
