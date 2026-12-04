import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Badge, Party, partyOf, Pill, VoteTag } from './Pill.native';
import { maxScale } from './native/theme';
import { colors } from './tokens.generated';

const bgOf = (text: string) => StyleSheet.flatten(screen.getByText(text).parent!.props.style).backgroundColor;
const fgOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color;

describe('Pill (native)', () => {
  test('renders its text on one line, capped for Dynamic Type', async () => {
    await render(<Pill tone="law">Became law</Pill>);
    const t = screen.getByText('Became law');
    expect(t.props.numberOfLines).toBe(1);
    expect(t.props.maxFontSizeMultiplier).toBe(maxScale.tag);
    expect(bgOf('Became law')).toBe(colors.light.successSoft);
    expect(fgOf('Became law')).toBe(colors.light.success);
  });

  test.each([
    ['neutral', 'surface2', 'muted'],
    ['passed', 'accentSoft', 'accent'],
    ['president', 'indSoft', 'ind'],
    ['bad', 'dangerSoft', 'danger'],
  ] as const)('%s tone', async (tone, bg, fg) => {
    await render(<Pill tone={tone}>Tag</Pill>);
    expect(bgOf('Tag')).toBe(colors.light[bg]);
    expect(fgOf('Tag')).toBe(colors.light[fg]);
  });

  test('defaults to neutral; nothing without children', async () => {
    const { rerender } = await render(<Pill>Default</Pill>);
    expect(bgOf('Default')).toBe(colors.light.surface2);
    await rerender(<Pill>{''}</Pill>);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('Party', () => {
  test.each([
    ['D', 'demSoft', 'dem'],
    ['R', 'repSoft', 'rep'],
    ['I', 'indSoft', 'ind'],
  ] as const)('%s', async (party, bg, fg) => {
    await render(<Party party={party} />);
    expect(bgOf(party)).toBe(colors.light[bg]);
    expect(fgOf(party)).toBe(colors.light[fg]);
  });

  test('children replace the code; partyOf maps names', async () => {
    await render(<Party party="Democratic">D-OR</Party>);
    expect(bgOf('D-OR')).toBe(colors.light.demSoft);
    expect(partyOf('Republican')).toBe('R');
  });
});

describe('VoteTag', () => {
  test.each([
    ['Yes', 'yesSoft', 'yes'],
    ['No', 'noSoft', 'no'],
    ['Present', 'surface2', 'muted'],
    ['Not Voting', 'surface2', 'muted'],
  ] as const)('%s', async (vote, bg, fg) => {
    await render(<VoteTag vote={vote} />);
    expect(bgOf(vote)).toBe(colors.light[bg]);
    expect(fgOf(vote)).toBe(colors.light[fg]);
  });

  test('children replace the label', async () => {
    await render(<VoteTag vote="Yes">Aye</VoteTag>);
    expect(screen.getByText('Aye')).toBeTruthy();
  });
});

describe('Badge', () => {
  test('a danger count marker', async () => {
    await render(<Badge style={{ marginTop: 1 }}>3</Badge>);
    expect(bgOf('3')).toBe(colors.light.danger);
    expect(fgOf('3')).toBe(colors.light.onAccent);
    expect(StyleSheet.flatten(screen.getByText('3').parent!.props.style)).toMatchObject({ minWidth: 18, marginTop: 1 });
  });
});
