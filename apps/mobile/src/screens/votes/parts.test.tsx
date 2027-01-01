import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, renderWithStore, screen, within } from '@congress/test-utils/native';
import { houseVote355Members, voteMember } from '@congress/test-utils/fixtures/senate';
import { crossedSet, type VoteMember } from '@congress/core/votes';
import { MemberVoteList, ResultPill } from './parts';

const os = Platform.OS;
const jestWindow = Dimensions.get('window');
// Jest's own window is 750 wide, a tablet; most cases here are about a phone.
const resize = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { ...jestWindow, width, fontScale } }));
beforeEach(async () => {
  await resize(390);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
});
afterEach(async () => {
  jest.restoreAllMocks();
  Platform.OS = os;
  await act(() => Dimensions.set({ window: jestWindow }));
});

const member = (name: string, party: string, state: string, vote: VoteMember['vote'], over: Partial<VoteMember> = {}) =>
  voteMember({ name, lastName: name.split(' ').pop()!, party, state, vote, bioguideId: name, lisId: undefined, ...over });

const small = [
  member('Nanette Barragán', 'D', 'CA', 'Yes'),
  member('John Cornyn', 'R', 'TX', 'Yes'),
  member('Ted Cruz', 'R', 'TX', 'Yes'),
  member('Rand Paul', 'R', 'KY', 'No', { bioguideId: undefined, lisId: 'S348' }),
  member('Bernie Sanders', 'I', 'VT', 'Present'),
  member('No Ids', 'D', 'MA', 'Not Voting', { bioguideId: undefined }),
];

const show = (members: VoteMember[], note?: string) => renderWithStore(<MemberVoteList members={members} note={note} />);
// Each row is one element labelled "Name (P-ST), vote".
const rows = () => screen.queryAllByLabelText(/\([DRI](-\w\w)?\), /);
const names = () => rows().map((r) => String(r.props.accessibilityLabel).split(' (')[0]);
const line = (text: string) => screen.getByText(text);
// The Android live region around the result line.
const region = (text: string) => {
  let node = line(text).parent;
  while (node && !node.props.accessibilityLiveRegion) node = node.parent;
  return node?.props.accessibilityLiveRegion;
};
const search = (q: string) => fireEvent.changeText(screen.getByLabelText('Name or state'), q);
const choose = (label: string) => fireEvent.press(screen.getByRole('radio', { name: label }));
const groupBy = async (label: string) => {
  await fireEvent.press(screen.getByRole('combobox', { name: 'Group by' }));
  await fireEvent.press(screen.getByRole('button', { name: label }));
};
const headings = () => screen.queryAllByRole('header').map((h) => [h.props.children].flat().join(''));
const showAll = () => fireEvent.press(screen.getByRole('button', { name: /^Show all/ }));

describe('MemberVoteList', () => {
  test('everyone by last name; a row is one element, a link only with a Bioguide ID, 44pt tall', async () => {
    const { navigator } = await show(small, 'a note');
    expect(names()).toEqual(['Nanette Barragán', 'John Cornyn', 'Ted Cruz', 'No Ids', 'Rand Paul', 'Bernie Sanders']);
    expect(headings()).toEqual([]);
    expect(screen.getByLabelText('No Ids (D-MA), Not voting')).toBeTruthy();
    expect(screen.getByLabelText('Rand Paul (R-KY), No').props.accessible).toBe(true);
    for (const r of rows()) expect(StyleSheet.flatten(r.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(screen.getAllByTestId('member-row')).toHaveLength(4);
    await fireEvent.press(screen.getByRole('link', { name: 'Ted Cruz (R-TX), Yes' }));
    expect(navigator.push).toHaveBeenCalledWith('/member/Ted Cruz', undefined);
    expect(screen.queryByRole('link', { name: /Rand Paul/ })).toBeNull();
    expect(line('Showing 6 of 6 members')).toBeTruthy();
    expect(screen.getByText('a note')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
  });

  test('each vote choice; Present only when someone voted present', async () => {
    await show(small);
    expect(screen.getByRole('radio', { name: 'All 6' })).toBeChecked();
    for (const [choice, expected] of [
      ['Yes, 3', ['Nanette Barragán', 'John Cornyn', 'Ted Cruz']],
      ['No, 1', ['Rand Paul']],
      ['Not voting, 1', ['No Ids']],
      ['Present, 1', ['Bernie Sanders']],
      ['Crossed party, 1', [...crossedSet(small)].map((m) => m.name)],
    ] as const) {
      await choose(choice);
      expect(names()).toEqual(expected);
    }
    expect(line('1 member matches')).toBeTruthy();
    await show(small.slice(0, 3));
    expect(screen.queryByRole('radio', { name: /^Present/ })).toBeNull();
    expect(screen.getByRole('radio', { name: 'No, 0' })).toBeTruthy();
  });

  test('with an empty search every choice lists as many as it counts', async () => {
    await show(houseVote355Members());
    const labels = ['All 431', 'Yes, 376', 'No, 43', 'Not voting, 12', 'Crossed party, 43'];
    for (const label of [...labels.slice(1), labels[0]]) {
      await choose(label);
      // under 21 matches there is no button
      if (screen.queryByRole('button', { name: /^Show all/ })) await showAll();
      expect(rows()).toHaveLength(Number(label.split(' ').pop()));
    }
  }, 30000);

  test('a state and its code find the same members; accents are ignored; no match says what to do', async () => {
    await show(small);
    await search('Texas');
    const texas = names();
    expect(line('2 members match')).toBeTruthy();
    await search('TX');
    expect(names()).toEqual(texas);
    await search('Barragan');
    expect(names()).toEqual(['Nanette Barragán']);
    // the counts are for the whole vote
    expect(screen.getByRole('radio', { name: 'All 6' })).toBeTruthy();
    await search('zzz');
    expect(rows()).toHaveLength(0);
    expect(line('No members match. Try a last name or a state.')).toBeTruthy();
  });

  test('grouping by state, party and vote', async () => {
    await show(small);
    expect(headings()).toEqual([]);
    await groupBy('State');
    expect(headings()).toEqual(['California, 1', 'Kentucky, 1', 'Massachusetts, 1', 'Texas, 2', 'Vermont, 1']);
    await groupBy('Party');
    expect(headings()).toEqual(['Republicans, 3', 'Democrats, 2', 'Independents, 1']);
    await groupBy('Vote');
    expect(headings()).toEqual(['Yes, 3', 'No, 1', 'Present, 1', 'Not voting, 1']);
  });

  test('the first 20 across groups, then "Show all"; a filter, search or grouping goes back to 20', async () => {
    await show(houseVote355Members());
    const expectFirst = () => expect(rows()).toHaveLength(20);
    expectFirst();
    expect(line('Showing 20 of 431 members')).toBeTruthy();
    await showAll();
    expect(rows()).toHaveLength(431);
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    await choose('Yes, 376');
    expectFirst();
    expect(line('Showing 20 of 376 members who match')).toBeTruthy();
    await showAll();
    await search('texas');
    expectFirst();
    await showAll();
    await groupBy('Party');
    expectFirst();
    // the heading counts its whole group
    expect(headings()).toHaveLength(1);
    expect(headings()[0]).toMatch(/^Democrats, 1\d\d$/);
  }, 30000);

  test('a Speaker election shows names, has no vote choice and groups by candidate', async () => {
    const cast = (name: string, c: string) => member(name, 'R', 'TX', 'Not Voting', { cast: c });
    await show([cast('A Adams', 'Jeffries'), cast('B Bacon', 'Johnson'), cast('C Baird', 'Johnson')]);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText(/Crossed party/)).toBeNull();
    expect(screen.getByLabelText('A Adams (R-TX), Jeffries')).toBeTruthy();
    await groupBy('Vote');
    expect(headings()).toEqual(['Johnson, 2', 'Jeffries, 1']);
  });

  test('the result line is a live region, and VoiceOver hears it only when it changes', async () => {
    Platform.OS = 'ios';
    await show(small);
    const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);
    expect(region('Showing 6 of 6 members')).toBe('polite');
    expect(announce).not.toHaveBeenCalled();
    await choose('Yes, 3');
    expect(announce.mock.calls).toEqual([['3 members match']]);
    await groupBy('State');
    expect(announce).toHaveBeenCalledTimes(1);
    await search('zzz');
    expect(announce).toHaveBeenLastCalledWith('No members match. Try a last name or a state.');
  });

  test('on Android the live region does the announcing', async () => {
    Platform.OS = 'android';
    await show(small);
    await choose('Yes, 3');
    expect(region('3 members match')).toBe('polite');
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });
});

describe('MemberVoteList on a tablet and with large text', () => {
  const columns = () => screen.getAllByTestId('member-column');
  // The names in each column, top to bottom.
  const byColumn = () =>
    columns().map((c) => within(c).queryAllByLabelText(/\), /).map((r) => String(r.props.accessibilityLabel).split(' (')[0]));

  test.each([
    [390, 1, 20],
    [700, 2, 40],
    [820, 2, 40],
    [1100, 3, 60],
    [1180, 3, 60],
  ])('at %ipx: %i columns, the first %i', async (width, count, first) => {
    await resize(width);
    await show(houseVote355Members());
    expect(columns()).toHaveLength(count);
    expect(rows()).toHaveLength(first);
    expect(line(`Showing ${first} of 431 members`)).toBeTruthy();
  });

  test('an uneven number reads down the columns by last name, earlier ones longer, and rebalances', async () => {
    await resize(820);
    await show(small.slice(0, 5));
    expect(byColumn()).toEqual([
      ['Nanette Barragán', 'John Cornyn', 'Ted Cruz'],
      ['Rand Paul', 'Bernie Sanders'],
    ]);
    await resize(1180);
    expect(byColumn()).toEqual([['Nanette Barragán', 'John Cornyn'], ['Ted Cruz', 'Rand Paul'], ['Bernie Sanders']]);
  });

  test('each group has its own columns', async () => {
    await resize(820);
    await show(small);
    await groupBy('Party');
    expect(columns()).toHaveLength(6);
  });

  test.each([
    [390, 1, undefined],
    [820, 1, 'row'],
    [820, 2, undefined],
  ])('at %ipx, text scale %d, the controls share a row only with room for it', async (width, scale, direction) => {
    await resize(width, scale);
    await renderWithStore(<MemberVoteList members={houseVote355Members()} />);
    expect(StyleSheet.flatten(screen.getByTestId('member-controls').props.style).flexDirection).toBe(direction);
  });

  test('a rotation keeps the search text, the choice and the grouping', async () => {
    await resize(820);
    await show(small);
    await choose('Yes, 3');
    await groupBy('State');
    await search('tx');
    for (const width of [1180, 390, 820]) {
      await resize(width);
      expect(screen.getByLabelText('Name or state').props.value).toBe('tx');
      expect(screen.getByRole('radio', { name: 'Yes, 3' })).toBeChecked();
      expect(headings()).toEqual(['Texas, 2']);
      expect(names()).toEqual(['John Cornyn', 'Ted Cruz']);
    }
  });

  test('large text: one column at any width, the vote under the name', async () => {
    await resize(1180, 2);
    await show(small);
    expect(columns()).toHaveLength(1);
    for (const label of ['Ted Cruz (R-TX), Yes', 'Rand Paul (R-KY), No']) expect(StyleSheet.flatten(screen.getByLabelText(label).props.style).flexDirection).toBe('column');
  });
});

describe('ResultPill', () => {
  test('any result, passed, failed or neither, is shown in its own words', async () => {
    for (const result of ['Passed', 'Failed', 'Tabled']) {
      await renderWithStore(<ResultPill result={result} />);
      expect(screen.getByText(result)).toBeTruthy();
    }
  });
});
