import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import { MemberVotes, VoteBreakdown } from './parts';

afterEach(() => {
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const names = (list: string[]) => screen.getAllByText(new RegExp(`^(${list.join('|')})$`)).map((n) => String(n.props.children));

describe('MemberVotes grouping', () => {
  const members = [
    voteMember({ name: 'Zed', party: 'R', state: 'TX', vote: 'No', bioguideId: 'Z1' }),
    voteMember({ name: 'Adams', party: 'R', state: 'TX', vote: 'Yes', bioguideId: 'A1' }),
    voteMember({ name: 'Moss', party: 'D', state: 'AK', vote: 'Yes', bioguideId: 'M1' }),
    voteMember({ name: 'Bell', party: 'D', state: 'ZZ', vote: 'Yes', bioguideId: undefined, lisId: 'S9' }),
    voteMember({ name: 'Lone', party: 'I', state: 'ZZ', vote: 'Present', bioguideId: undefined, lisId: '' }),
  ];
  const all = ['Zed', 'Adams', 'Moss', 'Bell', 'Lone'];

  const group = async (label: string) => {
    await fireEvent.press(screen.getByRole('combobox', { name: /Group by/ }));
    await fireEvent.press(screen.getByText(label));
  };

  test('by state (the default): states in name order, a state the table does not know under its code, a state\'s members by name', async () => {
    await renderWithStore(<MemberVotes data={rollCall({ members })} title="How senators voted" />);
    // Alaska, Texas (Adams before Zed), then the unknown ZZ (Bell before Lone)
    expect(names(all)).toEqual(['Moss', 'Adams', 'Zed', 'Bell', 'Lone']);
  });

  test('by party: each party is a heading; members within it by state, then name', async () => {
    await renderWithStore(<MemberVotes data={rollCall({ members })} title="How senators voted" />);
    await group('Group by party');
    expect(screen.getByLabelText('Democrats')).toBeTruthy();
    expect(screen.getByLabelText('Republicans')).toBeTruthy();
    expect(screen.getByLabelText('Independents')).toBeTruthy();
    // Democrats, Independents, Republicans
    expect(names(all)).toEqual(['Moss', 'Bell', 'Lone', 'Adams', 'Zed']);
  });

  test('by vote: Yea before Nay before Present; the same vote by state', async () => {
    await renderWithStore(<MemberVotes data={rollCall({ members })} title="How senators voted" />);
    await group('Group by vote');
    expect(screen.getByLabelText('Yea')).toBeTruthy();
    expect(screen.getByLabelText('Nay')).toBeTruthy();
    expect(screen.getByLabelText('Present')).toBeTruthy();
    // Yea: AK, TX, ZZ; then Nay; then Present
    expect(names(all)).toEqual(['Moss', 'Adams', 'Bell', 'Zed', 'Lone']);
  });

  test('on a tablet each member takes under half the width', async () => {
    wide();
    await renderWithStore(<MemberVotes data={rollCall({ members })} title="How senators voted" />);
    let node = screen.getByText('Moss').parent;
    while (node && StyleSheet.flatten(node.props.style)?.width === undefined) node = node.parent;
    expect(StyleSheet.flatten(node!.props.style).width).toBe('47%');
  });
});

describe('VoteBreakdown', () => {
  const members = [
    voteMember({ name: 'Adams', party: 'R', state: 'TX', vote: 'Yes', bioguideId: 'A1' }),
    voteMember({ name: 'Bell', party: 'D', state: 'ZZ', vote: 'Yes', bioguideId: undefined, lisId: undefined }),
    voteMember({ name: 'Cole', party: 'D', state: 'OR', vote: 'Yes', bioguideId: undefined, lisId: 'S5' }),
    voteMember({ name: 'Dunn', party: 'D', state: 'OR', vote: 'No', bioguideId: 'D1' }),
    voteMember({ name: 'Abel', party: 'D', state: 'OR', vote: 'Yes', bioguideId: 'B1' }),
  ];

  test('members with a Bioguide ID link to their page; the others are plain rows with the same label', async () => {
    const { navigator } = await renderWithStore(<VoteBreakdown data={rollCall({ members })} />);
    await fireEvent.press(screen.getByLabelText(/^Adams, /));
    expect(navigator.push).toHaveBeenCalledWith('/member/A1', undefined);
    expect(screen.getAllByTestId('member-row')).toHaveLength(2);
    expect(screen.getByLabelText('Bell, D, ZZ: Yes')).toBeTruthy();
    // a state the table does not know is shown as its code
    expect(screen.getByText('ZZ')).toBeTruthy();
  });

  test('the search matches a state by its full name, and shows nothing for a miss', async () => {
    await renderWithStore(<VoteBreakdown data={rollCall({ members })} />);
    await fireEvent.changeText(screen.getByLabelText('Find a member or state'), 'oregon');
    // two senators of one state: by name
    expect(names(['Abel', 'Cole'])).toEqual(['Abel', 'Cole']);
    expect(screen.queryByText('Adams')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Find a member or state'), 'ZZ');
    expect(screen.getByText('Bell')).toBeTruthy();
    expect(screen.queryByText('Cole')).toBeNull();
  });

  test('on a tablet the rows sit in two columns', async () => {
    wide();
    await renderWithStore(<VoteBreakdown data={rollCall({ members })} summary={false} />);
    let node = screen.getByText('Adams').parent;
    while (node && StyleSheet.flatten(node.props.style)?.width === undefined) node = node.parent;
    expect(StyleSheet.flatten(node!.props.style).width).toBe('47%');
  });

  test('the summary links to the source when the roll call has one', async () => {
    await renderWithStore(<VoteBreakdown data={rollCall({ members, source: 'https://www.senate.gov/vote.xml' })} />);
    expect(screen.getByText(/^Source/)).toBeTruthy();
    await renderWithStore(<VoteBreakdown data={rollCall({ members, source: '' })} />);
    expect(screen.queryByText(/^Source/)).toBeNull();
  });
});
