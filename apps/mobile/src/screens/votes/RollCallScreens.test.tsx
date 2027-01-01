import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { colors } from '@congress/ui/tokens';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVote355, houseVoteDetailSparse, houseVoteEnvelope, houseVoteListItemAmendment, houseVoteMembers, houseVoteMembersSpeaker, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVote301, senateVoteList, senateVoteListEmpty, senateVoteListItem, voteMember } from '@congress/test-utils/fixtures/senate';
import { splitSentence, statusSentence } from '@congress/core/voteSentences';
import { HouseVoteScreen, SenateVoteScreen } from './RollCallScreens';
import { RollNav } from './parts';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const size = (width: number) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 844, scale: 2, fontScale: 1 } as ScaledSize);
const wide = () => size(1024);
// jest's own window is 750 wide, a tablet by the type scale.
const phone = () => size(390);
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

const members = [
  voteMember(),
  voteMember({ name: 'Cornyn', party: 'R', state: 'TX', vote: 'Yes', lisId: 'S287', bioguideId: 'C001056' }),
  voteMember({ name: 'Paul', party: 'R', state: 'KY', vote: 'No', lisId: 'S348', bioguideId: undefined }),
  voteMember({ name: 'Collins', party: 'R', state: 'ME', vote: 'Yes', lisId: 'S1', bioguideId: undefined }),
  voteMember({ name: 'Sanders', party: 'I', state: 'VT', vote: 'Present', lisId: 'S313', bioguideId: 'S000033' }),
  voteMember({ name: 'Warren', party: 'D', state: 'MA', vote: 'Not Voting', lisId: 'S366', bioguideId: 'W000817' }),
  voteMember({ name: 'Nostate', party: 'D', state: 'ZZ', vote: 'No', lisId: '', bioguideId: '' }),
];

// The seat chart: its image, legend and table button, all or none.
// The chart is the screens' only image.
const seatImage = () => screen.queryByRole('image');
const expectNoSeatChart = () => {
  expect(seatImage()).toBeNull();
  expect(screen.queryByTestId('seat-legend', { includeHiddenElements: true })).toBeNull();
  expect(screen.queryByText('View as table')).toBeNull();
};
const expectSeatChart = () => {
  expect(seatImage()).toBeTruthy();
  expect(screen.getByTestId('seat-legend', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('View as table')).toBeTruthy();
};

// A heading (the band's title, a section's) by name.
const header = (name: string | RegExp) => screen.queryByRole('header', { name });
// The header options the screen last set (title, share button).
const headerOptions = () => {
  const seen: { title?: string; headerRight?: () => React.ReactNode }[] = [];
  jest.spyOn(Stack, 'Screen').mockImplementation(((p: { options: (typeof seen)[number] }) => {
    seen.push(p.options);
    return null;
  }) as never);
  return () => seen.at(-1)!;
};

// The space under the band and between sections follows the web's, loaded or not.
test.each([
  [390, 20, 46],
  [820, 24, 52],
  [1180, 34, 60],
])('at %ipx the body starts and spaces as the web does', async (width, paddingTop, gap) => {
  size(width);
  stub = stubFetch({});
  stub.hold();
  await renderWithStore(<SenateVoteScreen congress={119} session={2} roll={301} />);
  expect(StyleSheet.flatten(screen.getByTestId('vote-body').props.style)).toEqual({ paddingTop, gap });
});

describe('SenateVoteScreen', () => {
  beforeEach(() => void phone());
  const S301 = '/api/vote/senate/119/2/301';
  const routes = (vote = senateVote301()) => ({
    [S301]: { body: vote },
    '/api/votes/senate/119/2': { body: senateVoteList({ session: 2, votes: [senateVoteListItem({ roll: 301, date: '2026-12-10', issue: 'PN1272-16', result: 'Confirmed', title: 'Zachary Paul West' })] }) },
    '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) },
  });
  const show = () => renderWithStore(<SenateVoteScreen congress={119} session={2} roll={301} />);

  test('the header and the band read "Senate vote 301", with a share button', async () => {
    const options = headerOptions();
    stub = stubFetch(routes());
    await show();
    expect(await screen.findByText('How the Senate voted')).toBeTruthy();
    expect(screen.getByText('Senate vote 301')).toBeTruthy();
    expect(options().title).toBe('Senate vote 301');
    await renderWithStore(<>{options().headerRight!()}</>);
    expect(screen.getAllByTestId('share-button').length).toBe(1);
  });

  test('a nomination: totals, seats, parties, facts, members and the end of the page', async () => {
    stub = stubFetch(routes());
    const { navigator } = await show();
    await screen.findByText('How the Senate voted');
    expect(header(/Zachary Paul West/)).toBeTruthy();
    expect(screen.getByLabelText('51 yes, 46 no')).toBeTruthy();
    expect(screen.getByLabelText('Republican: 51 yes, 0 no, 2 not voting')).toBeTruthy();
    expect(screen.getByLabelText('Democratic: 0 yes, 44 no, 1 not voting')).toBeTruthy();
    expect(screen.getByLabelText('Total: 51 yes, 46 no, 3 not voting')).toBeTruthy();
    expectSeatChart();
    expect(screen.getByText('By party')).toBeTruthy();
    expect(screen.getByText('At a glance')).toBeTruthy();
    expect(screen.getByText('A simple majority')).toBeTruthy();
    expect(screen.getByText('How each member voted')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('measure-link'));
    expect(navigator.push).toHaveBeenLastCalledWith('/nomination/119/1272-16', undefined);
    await fireEvent.press(screen.getByTestId('roll-prev'));
    expect(navigator.push).toHaveBeenLastCalledWith('/vote/senate/119/2/300', undefined);
    expect(screen.queryByTestId('roll-next')).toBeNull();
    await fireEvent.press(screen.getByText('Open on senate.gov'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(senateVote301().source);
    expect(screen.getByText(/roll-call XML · /)).toBeTruthy();
    await sweep();
  });

  test('loading shows the band at once, with no previous or next; demo mode says why senators are not links', async () => {
    wide();
    stub = stubFetch(routes());
    const release = stub.hold();
    await renderWithStore(<SenateVoteScreen congress={119} session={2} roll={301} />, { config: { demoKey: true } });
    expect(header('Senate vote 301')).toBeTruthy();
    expect(screen.getByText('Loading Senate vote 301')).toBeTruthy();
    expectNoSeatChart();
    expect(screen.queryByTestId('roll-prev')).toBeNull();
    release();
    expect(await screen.findByText(/Senators link to their member pages/)).toBeTruthy();
    await sweep();
  });

  test('a record with no members or source: no totals, seats, party table or official link', async () => {
    stub = stubFetch(routes(senateVote301({ members: [], source: '', majority: undefined, document: undefined, documentTitle: undefined, description: '' })));
    await show();
    await screen.findByText('At a glance');
    expect(screen.queryByText('How the Senate voted')).toBeNull();
    expect(screen.queryByText('By party')).toBeNull();
    expectNoSeatChart();
    expect(screen.queryByText('Open on senate.gov')).toBeNull();
    expect(screen.queryByText('Needed')).toBeNull();
  });

  test('nobody voting yes or no: no seat chart', async () => {
    stub = stubFetch(routes(senateVote301({ members: [voteMember({ vote: 'Present' }), voteMember({ vote: 'Not Voting' })] })));
    await show();
    await screen.findByText('How each member voted');
    expectNoSeatChart();
  });

  test('a failing vote: the band, why, previous and next, and Try again', async () => {
    stub = stubFetch({ [S301]: { status: 500, body: { error: 'Upstream is down' } }, '/api/votes/senate/119/2': { body: senateVoteListEmpty() } });
    const { navigator } = await show();
    expect(await screen.findByText('This vote can’t be shown')).toBeTruthy();
    expect(screen.getByText('Upstream is down')).toBeTruthy();
    expectNoSeatChart();
    expect(header('Senate vote 301')).toBeTruthy();
    expect(screen.queryByText('At a glance')).toBeNull();
    await fireEvent.press(screen.getByTestId('roll-next'));
    expect(navigator.push).toHaveBeenLastCalledWith('/vote/senate/119/2/302', undefined);
    const before = stub.calls.length;
    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });
});

describe('HouseVoteScreen', () => {
  beforeEach(() => void phone());
  const H355 = '/api/cg/house-vote/119/2/355';
  const routes = (vote = houseVote355(), members = houseVoteMembersEnvelope()) => ({
    [H355]: { body: houseVoteEnvelope(vote) },
    [`${H355}/members`]: { body: members },
    '/api/cg/house-vote/119/2': { body: houseVotesEnvelope(undefined, { pagination: { count: 360 } }) },
    '/api/cg/bill/119/hr/11270': { body: { bill: { title: 'Farm, Food, and National Security Act of 2026' } } },
  });
  const show = (config?: { demoKey: boolean }) => renderWithStore(<HouseVoteScreen congress={119} session={2} roll={355} />, config && { config });

  test('a screen reader meets the totals, then the parties, then the members, each as one element', async () => {
    stub = stubFetch(routes());
    await show();
    await screen.findByText('How each member voted');
    await screen.findAllByTestId('member-row');
    // Labelled elements in the order they are drawn, which is the order they are read in.
    const read = screen.container
      .queryAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.type === 'string')
      .map((n) => ({ label: String(n.props.accessibilityLabel), props: n.props }));
    const first = read.findIndex((e) => e.label === '376 yes, 43 no');
    expect(read.slice(first, first + 6).map((e) => e.label)).toEqual([
      '376 yes, 43 no',
      'Votes by party',
      'Republican: 168 yes, 43 no, 6 not voting',
      'Democratic: 207 yes, 0 no, 6 not voting',
      'Independent: 1 yes, 0 no, 0 not voting',
      'Total: 376 yes, 43 no, 12 not voting',
    ]);
    // Totals and party rows are single elements; the column heads are hidden.
    for (const e of [read[first], ...read.slice(first + 2, first + 6)]) expect(e.props.accessible).toBe(true);
    expect(screen.queryByText('Party')).toBeNull();
    expect(screen.getByText('Party', { includeHiddenElements: true })).toBeTruthy();
    // Then the members, each a link: name with party and state, then the vote.
    const rows = screen.getAllByTestId('member-row');
    expect(read.findIndex((e) => e.props.testID === 'member-row')).toBeGreaterThan(first + 5);
    for (const row of rows) {
      expect(row.props.accessibilityRole).toBe('link');
      expect(row.props.accessibilityLabel).toMatch(/^.+ \([DRI](-\w\w)?\), (Yes|No|Present|Not voting)$/);
    }
  });

  test('vote 355: 376 to 43, the shared sentences, the party table, facts and the end of the page', async () => {
    const options = headerOptions();
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await show();
    expect(header('House vote 355')).toBeTruthy();
    expect(screen.getByText('Loading House vote 355')).toBeTruthy();
    expect(screen.queryByTestId('roll-next')).toBeNull();
    release();
    expect(await screen.findByRole('header', { name: /Farm, Food, and National Security Act/ })).toBeTruthy();
    expect(options().title).toBe('House vote 355');
    expect(screen.getByText('House vote 355')).toBeTruthy();
    const totals = [
      { party: 'D' as const, yes: 207, no: 0, present: 0, nv: 6 },
      { party: 'R' as const, yes: 168, no: 43, present: 0, nv: 6 },
      { party: 'I' as const, yes: 1, no: 0, present: 0, nv: 0 },
    ];
    expect(screen.getByText(statusSentence({ chamber: 'House', question: 'On Passage', result: 'Passed', totals, date: '2026-12-11' }, new Date()))).toBeTruthy();
    expect(screen.getByText(splitSentence(totals))).toBeTruthy();
    expect(screen.getByLabelText('376 yes, 43 no')).toBeTruthy();
    expect(screen.getByLabelText('Republican: 168 yes, 43 no, 6 not voting')).toBeTruthy();
    expect(screen.getByLabelText('Democratic: 207 yes, 0 no, 6 not voting')).toBeTruthy();
    expect(screen.getByLabelText('Independent: 1 yes, 0 no, 0 not voting')).toBeTruthy();
    expect(screen.getByLabelText('Total: 376 yes, 43 no, 12 not voting')).toBeTruthy();
    expect(screen.getByText('Yea-and-Nay')).toBeTruthy();
    expect(screen.queryByText('Needed')).toBeNull();
    expect(screen.getByText('How each member voted')).toBeTruthy();
    // The chart draws the member list: one yes, one no, one present, one not voting.
    expectSeatChart();
    await fireEvent(seatImage()!, 'layout', { nativeEvent: { layout: { width: 358, height: 40, x: 0, y: 0 } } });
    expect(seatImage()!.props.accessibilityLabel).toMatch(/^4 members, one circle each/);
    expect(screen.getByText('H.R. 11270')).toHaveStyle({ color: colors.light.accent, textDecorationLine: 'underline' });
    await fireEvent.press(screen.getByTestId('measure-link'));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/11270', undefined);
    await fireEvent.press(screen.getByText('119th Congress, 2nd session'));
    expect(navigator.push).toHaveBeenLastCalledWith('/votes?chamber=house&congress=119&session=2', undefined);
    await fireEvent.press(screen.getByTestId('roll-next'));
    expect(navigator.push).toHaveBeenLastCalledWith('/house-vote/119/2/356', undefined);
    await fireEvent.press(screen.getByLabelText(/Arrington/));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/A000375', undefined);
    await fireEvent.press(screen.getByText('Clerk XML'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(houseVote355().sourceDataURL!);
    expect(screen.getByText('api.congress.gov/v3/house-vote/119/2/355')).toBeTruthy();
    await renderWithStore(<>{options().headerRight!()}</>);
    expect(screen.getByTestId('share-button')).toBeTruthy();
  });

  test('pull to refresh asks again', async () => {
    stub = stubFetch(routes());
    await show();
    await screen.findByText('How the House voted');
    const before = stub.calls.length;
    await scrollAndRefresh(screen, act);
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
    await sweep();
  });

  test.each([
    ['with', 'Rep. Smith'],
    ['without', undefined],
  ])('an amendment vote %s an author', async (_name, amendmentAuthor) => {
    wide();
    stub = stubFetch(routes(houseVote355({ ...houseVoteListItemAmendment(), sessionNumber: 2, rollCallNumber: 355, voteQuestion: 'On Agreeing to the Amendment', votePartyTotal: houseVote355().votePartyTotal, amendmentAuthor })));
    const { navigator } = await show();
    expect(await screen.findByRole('header', { name: /H\.Amdt\. 12/ })).toBeTruthy();
    expect(screen.queryByTestId('measure-link')).toBeNull();
    expect(screen.getByLabelText('376 yes, 43 no')).toBeTruthy();
    expect(screen.getByText('Recorded Vote')).toBeTruthy();
    expect(!!screen.queryByText('Offered by')).toBe(!!amendmentAuthor);
    await fireEvent.press(screen.getByRole('link', { name: 'H.Amdt. 12' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/amendment/119/hamdt/12', undefined);
  });

  test('a quorum call: no totals, but the parties that answered present', async () => {
    const present = (type: string, n: number) => ({ party: { type }, voteParty: type, yeaTotal: 0, nayTotal: 0, presentTotal: n, notVotingTotal: 1 });
    stub = stubFetch(routes(houseVote355({ voteQuestion: 'Call of the House', legislationType: undefined, legislationNumber: undefined, votePartyTotal: [present('R', 200), present('D', 190)] })));
    await show();
    expect(await screen.findByText('By party')).toBeTruthy();
    expect(screen.queryByText('How the House voted')).toBeNull();
    expect(screen.getByText('At a glance')).toBeTruthy();
    expect(screen.getByLabelText('Total: 0 yes, 0 no, 390 present, 2 not voting')).toBeTruthy();
    expect(screen.queryByTestId('measure-link')).toBeNull();
    expect(screen.getByTestId('vote-frames')).toHaveStyle({ flexDirection: 'column' });
  });

  test('a Speaker election: no totals and no party table, on a tablet', async () => {
    wide();
    stub = stubFetch(routes(houseVote355({ voteQuestion: 'Election of the Speaker', result: 'Johnson (LA)', legislationType: undefined, legislationNumber: undefined }), houseVoteMembersEnvelope(houseVoteMembersSpeaker())));
    await show();
    expect(await screen.findByText('At a glance')).toBeTruthy();
    expect(screen.queryByText('How the House voted')).toBeNull();
    expect(screen.queryByText('By party')).toBeNull();
    expect(screen.getByText('How each member voted')).toBeTruthy();
    expect(screen.getByTestId('vote-frames')).toHaveStyle({ flexDirection: 'row' });
  });

  test('totals with no major party have no split sentence', async () => {
    stub = stubFetch(routes(houseVote355({ votePartyTotal: [{ party: { type: 'I' }, voteParty: 'I', yeaTotal: 2, nayTotal: 1 }] })));
    await show();
    expect(await screen.findByLabelText('2 yes, 1 no')).toBeTruthy();
    expect(screen.queryByText(/voted (yes|no)/)).toBeNull();
  });

  test.each([
    ['an empty member list', []],
    ['nobody voting yes or no', houseVoteMembers().results!.slice(2)],
  ])('%s: no seat chart', async (_, results) => {
    stub = stubFetch(routes(houseVote355(), houseVoteMembersEnvelope(houseVoteMembers({ results }))));
    await show();
    await screen.findByLabelText('Name or state');
    expect(screen.getByText('How the House voted')).toBeTruthy();
    expectNoSeatChart();
  });

  test('party totals stay while the member votes load and then fail', async () => {
    stub = stubFetch({ ...routes(), [`${H355}/members`]: { status: 500, body: { error: 'Upstream is down' } } });
    const release = stub.hold(`${H355}/members`);
    await show();
    expect(await screen.findByLabelText('376 yes, 43 no')).toBeTruthy();
    expect(screen.getByText('Loading how members voted')).toBeTruthy();
    expectNoSeatChart();
    release();
    expect(await screen.findByText('Member votes can’t be shown')).toBeTruthy();
    expectNoSeatChart();
    expect(screen.getByText('Upstream is down')).toBeTruthy();
    expect(screen.getByLabelText('376 yes, 43 no')).toBeTruthy();
    const before = stub.calls.length;
    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
    expect(screen.getByText('By party')).toBeTruthy();
  });

  test('a sparse vote in demo mode, then a member list with no votes in it', async () => {
    stub = stubFetch(routes(houseVoteDetailSparse(), { } as never));
    await show({ demoKey: true });
    expect(await screen.findByText(/Member votes unavailable/)).toBeTruthy();
    expect(screen.queryByText('How the House voted')).toBeNull();
    expect(screen.queryByText('By party')).toBeNull();
    expect(screen.queryByText('Clerk XML')).toBeNull();
    expect(stub.calls.some((c) => String(JSON.stringify(c)).includes('/bill/'))).toBe(false);
  });

  test('a failing vote: the band, why, previous and next, and Try again', async () => {
    stub = stubFetch({ [H355]: { status: 404, body: { error: 'No such roll call' } } });
    const { navigator } = await show();
    expect(await screen.findByText('This vote can’t be shown')).toBeTruthy();
    expect(screen.getByText('No such roll call')).toBeTruthy();
    expect(header('House vote 355')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('roll-prev'));
    expect(navigator.push).toHaveBeenLastCalledWith('/house-vote/119/2/354', undefined);
    const before = stub.calls.length;
    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('a missing vote', async () => {
    stub = stubFetch({ [H355]: { body: {} } });
    await show();
    expect(await screen.findByText('Roll call not found.')).toBeTruthy();
  });

  test('before the 115th Congress there are no House votes, and nothing to try again', async () => {
    stub = stubFetch({ '/api/cg/house-vote/114/2/355': { status: 404, body: { error: 'x' } } });
    await renderWithStore(<HouseVoteScreen congress={114} session={2} roll={355} />);
    expect(await screen.findByText(/from the 115th Congress/)).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.getByText('Open the official roll call')).toBeTruthy();
  });
});

describe('both chambers', () => {
  const S = '/api/vote/senate/119/1/372';
  const H = '/api/cg/house-vote/119/1/190';
  test.each([
    ['Senate', { [S]: { body: rollCall({ members }) }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } }, <SenateVoteScreen key="s" congress={119} session={1} roll={372} />],
    ['House', { [H]: { body: houseVoteEnvelope() }, [`${H}/members`]: { body: houseVoteMembersEnvelope() }, '/api/cg/house-vote/119/1': { body: {} } }, <HouseVoteScreen key="h" congress={119} session={1} roll={190} />],
  ])('the %s screen offers the same search, choices and grouping', async (_, routes, el) => {
    stub = stubFetch(routes);
    await renderWithStore(el, { config: { demoKey: true } });
    expect(await screen.findByLabelText('Name or state')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'How each member voted' })).toBeTruthy();
    const choices = screen.getAllByRole('radio').map((r) => String(r.props.accessibilityLabel).replace(/,? \d+$/, ''));
    expect(choices.filter((c) => c !== 'Present')).toEqual(['All', 'Yes', 'No', 'Not voting', 'Crossed party']);
    await fireEvent.press(screen.getByRole('combobox', { name: 'Group by' }));
    for (const name of ['None', 'State', 'Party', 'Vote']) expect(screen.getByRole('button', { name })).toBeTruthy();
  });

  test('another roll call starts the member list afresh', async () => {
    stub = stubFetch({ [S]: { body: rollCall({ members }) }, [S.replace('372', '373')]: { body: rollCall({ roll: 373, members }) }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    const view = await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />);
    await fireEvent.changeText(await screen.findByLabelText('Name or state'), 'Cornyn');
    await view.rerender(<SenateVoteScreen congress={119} session={1} roll={373} />);
    await waitFor(() => expect(screen.getByLabelText('Name or state').props.value).toBe(''));
  });
});

describe.each([
  [390, 'phone', 1, 20],
  [820, 'tablet', 2, 40],
  [1180, 'desktop', 3, 60],
] as const)('layout at %ipx (%s)', (width, step, columns, first) => {
  const S301 = '/api/vote/senate/119/2/301';
  const H355 = '/api/cg/house-vote/119/2/355';
  // The box that holds the frames: from the "By party" title, up through its two lines.
  const aside = () => StyleSheet.flatten(screen.getByRole('header', { name: 'By party' }).parent!.parent!.parent!.props.style) ?? {};
  const check = async () => {
    await screen.findByText('Name or state', { includeHiddenElements: true });
    if (step === 'phone') expect(aside().flexDirection).toBeUndefined();
    if (step === 'tablet') expect(aside()).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    if (step === 'desktop') expect(aside().width).toBe(350);
    expect(screen.getAllByTestId('member-column')).toHaveLength(columns);
    expect(screen.getByText(new RegExp(`^Showing ${first} of `))).toBeTruthy();
  };

  test('the Senate screen', async () => {
    size(width);
    stub = stubFetch({ [S301]: { body: senateVote301() }, '/api/votes/senate/119/2': { body: senateVoteListEmpty() } });
    await renderWithStore(<SenateVoteScreen congress={119} session={2} roll={301} />, { config: { demoKey: true } });
    await check();
  });

  test('the House screen', async () => {
    size(width);
    stub = stubFetch({
      [H355]: { body: houseVoteEnvelope(houseVote355()) },
      [`${H355}/members`]: { body: houseVoteMembersEnvelope(houseVoteMembers({ results: Array.from({ length: 100 }, (_, i) => ({ bioguideID: `X${i}`, firstName: 'Pat', lastName: `L${i}`, voteCast: 'Aye', voteParty: 'R', voteState: 'TX' })) })) },
      '/api/cg/house-vote/119/2': { body: houseVotesEnvelope() },
    });
    await renderWithStore(<HouseVoteScreen congress={119} session={2} roll={355} />, { config: { demoKey: true } });
    await check();
  });
});

test('with large text the two frames of a quorum call stack on a tablet', async () => {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 820, height: 1180, scale: 2, fontScale: 2 } as ScaledSize);
  stub = stubFetch({
    '/api/vote/senate/119/1/372': { body: rollCall({ members: [voteMember({ vote: 'Present' })] }) },
    '/api/votes/senate/119/1': { body: senateVoteListEmpty() },
  });
  await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />, { config: { demoKey: true } });
  await screen.findByText('At a glance');
  expect(StyleSheet.flatten(screen.getByTestId('vote-frames').props.style).flexDirection).toBe('column');
});

describe('parts', () => {
  test('RollNav at the end of a session has no next', async () => {
    const { navigator } = await renderWithStore(<RollNav roll={5} last={5} href={(r) => `/x/${r}`} />);
    expect(screen.queryByTestId('roll-next')).toBeNull();
    await fireEvent.press(screen.getByTestId('roll-prev'));
    expect(navigator.push).toHaveBeenCalledWith('/x/4', undefined);
  });

});

describe('a roll call after a refresh that failed', () => {
  const down = { status: 500, body: { error: 'Upstream is down' } };
  const S = '/api/vote/senate/119/2/301';
  const H = '/api/cg/house-vote/119/2/355';
  test.each([
    ['Senate', S, senateVote301(), <SenateVoteScreen key="s" congress={119} session={2} roll={301} />],
    ['House', H, houseVoteEnvelope(houseVote355()), <HouseVoteScreen key="h" congress={119} session={2} roll={355} />],
  ])('%s: the vote stays, it says so, and trying again clears it', async (chamber, path, body, screenOf) => {
    stub = stubFetch({ [path]: { body } });
    await renderWithStore(screenOf, { config: { demoKey: true } });
    await screen.findByText(`How the ${chamber} voted`);
    stub.set({ [path]: down });
    await scrollAndRefresh(screen, act);
    expect(await screen.findByText('Couldn’t refresh')).toBeTruthy();
    expect(screen.getByText(`How the ${chamber} voted`)).toBeTruthy();
    stub.set({ [path]: { body } });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });
});
