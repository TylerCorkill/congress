import { describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text as RNText, View, useColorScheme } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Card, ErrorBox, Fact, Facts, Notice, Section } from './Card.native';
import { colors } from './tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
const scheme = jest.mocked(useColorScheme);

const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

describe('Card', () => {
  test('a surface with a border and radius; bare strings become text', async () => {
    await render(<Card>Plain text</Card>);
    const text = screen.getByText('Plain text');
    const box = flat(text.parent!);
    expect(box).toMatchObject({ backgroundColor: colors.light.surface, borderColor: colors.light.border, borderWidth: 1 });
    expect(box.paddingHorizontal).toBeUndefined();
  });

  test('padded adds the inset; elements are left alone; style merges', async () => {
    await render(
      <Card padded style={{ marginTop: 4 }}>
        <View testID="inner" />
      </Card>,
    );
    expect(screen.getByTestId('inner')).toBeTruthy();
    const box = flat(screen.getByTestId('inner').parent!);
    expect(box).toMatchObject({ paddingHorizontal: 18, paddingVertical: 16, marginTop: 4 });
  });

  test('has no card shadow in dark mode', async () => {
    scheme.mockReturnValue('dark');
    await render(<Card>Dark</Card>);
    expect(flat(screen.getByText('Dark').parent!).backgroundColor).toBe(colors.dark.surface);
    expect(flat(screen.getByText('Dark').parent!).boxShadow).toBeUndefined();
    scheme.mockReturnValue('light');
  });
});

describe('Section', () => {
  test('renders nothing without a body', async () => {
    const { toJSON } = await render(<Section title="Empty">{null}</Section>);
    expect(toJSON()).toBeNull();
  });

  test('a header with the title and the aside, then the body', async () => {
    await render(
      <Section title="Actions" aside={<RNText>12 total</RNText>} style={{ marginTop: 1 }}>
        <RNText>Body</RNText>
      </Section>,
    );
    expect(screen.getByRole('header').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Actions')).toBeTruthy();
    expect(screen.getByText('12 total')).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });
});

describe('Facts and Fact', () => {
  test('a name and its value', async () => {
    await render(
      <Facts style={{ marginTop: 1 }}>
        <Fact name="Sponsor">Smith</Fact>
        <Fact name="Cosponsors">{0}</Fact>
      </Facts>,
    );
    expect(screen.getByText(/Sponsor/)).toBeTruthy();
    expect(screen.getByText('Smith')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
  });

  test('a fact without a value renders nothing', async () => {
    const { toJSON } = await render(<Fact name="Missing">{null}</Fact>);
    expect(toJSON()).toBeNull();
  });
});

describe('Notice', () => {
  test('info is a polite summary in accent', async () => {
    await render(<Notice>Demo key</Notice>);
    const n = screen.getByText('Demo key').parent!;
    expect(n.props.accessibilityRole).toBe('summary');
    expect(n.props.accessibilityLiveRegion).toBe('polite');
    expect(flat(n).backgroundColor).toBe(colors.light.accentSoft);
    expect(flat(screen.getByText('Demo key')).color).toBe(colors.light.accent);
  });

  test.each([
    ['warning', 'warningSoft', 'warning'],
    ['success', 'successSoft', 'success'],
  ] as const)('%s tone', async (tone, bg, fg) => {
    await render(<Notice tone={tone}>Msg</Notice>);
    expect(flat(screen.getByText('Msg').parent!).backgroundColor).toBe(colors.light[bg]);
    expect(flat(screen.getByText('Msg')).color).toBe(colors.light[fg]);
  });

  test('danger is an assertive alert', async () => {
    await render(
      <Notice tone="danger" style={{ marginTop: 2 }}>
        Failed
      </Notice>,
    );
    const n = screen.getByText('Failed').parent!;
    expect(n.props.accessibilityRole).toBe('alert');
    expect(n.props.accessibilityLiveRegion).toBe('assertive');
    expect(flat(n).marginTop).toBe(2);
  });
});

describe('ErrorBox', () => {
  test('an assertive alert with the message and a hidden warning mark', async () => {
    await render(<ErrorBox style={{ marginTop: 1 }}>Could not load</ErrorBox>);
    const box = screen.getByText(/Could not load/).parent!;
    expect(box.props.accessibilityRole).toBe('alert');
    expect(box.props.accessibilityLiveRegion).toBe('assertive');
    expect(screen.getByText(/Could not load/)).toBeTruthy();
    expect(screen.getByText('⚠', { exact: false, includeHiddenElements: true }).props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
