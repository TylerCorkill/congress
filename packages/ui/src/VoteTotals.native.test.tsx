import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { colors } from './tokens.generated';
import { VoteTotals, voteShares } from './VoteTotals.native';

const color = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color;
const json = () => JSON.stringify(screen.toJSON());

describe('VoteTotals', () => {
  test('reads as one element; each count has its word in its color', async () => {
    await render(<VoteTotals yes={376} no={43} style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('376 yes, 43 no')).toBeTruthy();
    expect(color('376')).toBe(colors.light.yes);
    expect(color('Yes')).toBe(colors.light.yes);
    expect(color('43')).toBe(colors.light.no);
    expect(color('No')).toBe(colors.light.no);
    expect(json()).toContain(`"flexGrow":${376 / 419}`);
    expect(json()).toContain('"height":20');
  });

  test('the big digits have room above them: iOS clips them at a line height of 1', async () => {
    await render(<VoteTotals yes={376} no={43} />);
    const style = StyleSheet.flatten(screen.getByText('376').props.style);
    expect(style.lineHeight).toBeGreaterThan(style.fontSize!);
  });

  test('compact: one line each, grouped, thinner bar', async () => {
    await render(<VoteTotals yes={1204} no={43} compact />);
    expect(color('1,204 yes')).toBe(colors.light.yes);
    expect(color('43 no')).toBe(colors.light.no);
    expect(json()).toContain('"height":10');
  });

  test.each([
    [435, 0, colors.light.yes, colors.light.no],
    [0, 99, colors.light.no, colors.light.yes],
    [0, 0, colors.light.scale2, colors.light.yes],
  ])('%i to %i: no sliver for a zero side', async (yes, no, there, gone) => {
    await render(<VoteTotals yes={yes} no={no} />);
    expect(json()).toContain(`"backgroundColor":"${there}"`);
    expect(json()).not.toContain(`"backgroundColor":"${gone}"`);
  });

  test('re-exports voteShares', () => {
    expect(voteShares(1, 1)).toEqual([0.5, 0.5]);
  });
});
