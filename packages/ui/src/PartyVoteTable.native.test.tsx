import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { PartyVoteTable, partyVoteRows, type PartyVote } from './PartyVoteTable.native';
import { colors } from './tokens.generated';

const house: PartyVote[] = [
  { party: 'D', yes: 207, no: 0, notVoting: 6 },
  { party: 'I', yes: 1, no: 0, notVoting: 0 },
  { party: 'R', yes: 168, no: 43, notVoting: 6 },
];
const color = (text: string) => StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style).color;
const labels = () => screen.getAllByLabelText(/: /).map((r) => r.props.accessibilityLabel);

describe('PartyVoteTable', () => {
  test('each row reads as one sentence, ordered, with a Total; party and vote words are colored', async () => {
    await render(<PartyVoteTable parties={house} style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Votes by party')).toBeTruthy();
    expect(labels()).toEqual([
      'Republican: 168 yes, 43 no, 6 not voting',
      'Democratic: 207 yes, 0 no, 6 not voting',
      'Independent: 1 yes, 0 no, 0 not voting',
      'Total: 376 yes, 43 no, 12 not voting',
    ]);
    expect(color('Yes')).toBe(colors.light.yes);
    expect(color('No')).toBe(colors.light.no);
    expect(color('Republican')).toBe(colors.light.rep);
    expect(color('Democratic')).toBe(colors.light.dem);
    expect(color('Independent')).toBe(colors.light.ind);
    expect(screen.queryByText('Present', { includeHiddenElements: true })).toBeNull();
  });

  test('Present column when someone voted present; one party', async () => {
    await render(<PartyVoteTable parties={[{ ...house[2], present: 2 }]} />);
    expect(screen.getByText('Present', { includeHiddenElements: true })).toBeTruthy();
    expect(labels()).toEqual(['Republican: 168 yes, 43 no, 2 present, 6 not voting', 'Total: 168 yes, 43 no, 2 present, 6 not voting']);
  });

  describe('large text', () => {
    const window = Dimensions.get('window');
    afterEach(() => Dimensions.set({ window }));

    test('each party is a block of labeled counts, with the same sentences', async () => {
      Dimensions.set({ window: { ...window, fontScale: 2 } });
      await render(<PartyVoteTable parties={house} />);
      expect(labels()).toEqual([
        'Republican: 168 yes, 43 no, 6 not voting',
        'Democratic: 207 yes, 0 no, 6 not voting',
        'Independent: 1 yes, 0 no, 0 not voting',
        'Total: 376 yes, 43 no, 12 not voting',
      ]);
      // every block names its counts, and there is no row of column heads
      for (const word of ['Yes', 'No', 'Not voting']) expect(screen.getAllByText(word)).toHaveLength(4);
      expect(screen.queryByText('Party', { includeHiddenElements: true })).toBeNull();
      expect(StyleSheet.flatten(screen.getByText('Republican').props.style).color).toBe(colors.light.rep);
    });

    test('`stacked` picks the form whatever the text size', async () => {
      await render(<PartyVoteTable parties={[{ ...house[2], present: 2 }]} stacked />);
      expect(screen.getAllByText('Present')).toHaveLength(2);
    });
  });

  test('re-exports partyVoteRows', () => {
    expect(partyVoteRows([]).rows.map((r) => r.name)).toEqual(['Total']);
  });
});
