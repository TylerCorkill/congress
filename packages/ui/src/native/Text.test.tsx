import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Platform, StyleSheet, Text as RNText, View, useColorScheme } from 'react-native';
import { act, render, renderHook, screen } from '@congress/test-utils/native';
import { colors } from '../tokens.generated';
import { boxChildren, inText, Screen, Text, useFocusRing } from './Text';
import { textCap } from './theme';
import { FACES } from './theme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
const scheme = jest.mocked(useColorScheme);

describe('Text', () => {
  test('defaults to body, the text tone and the sans face', async () => {
    await render(<Text>Hello</Text>);
    const style = StyleSheet.flatten(screen.getByText('Hello').props.style);
    expect(style.color).toBe(colors.light.text);
    expect(style.fontFamily).toBe(FACES.sans[400]);
  });

  test.each([
    ['android', 2, 'serif', false],
    ['android', 1, 'serif', true],
    ['android', 2, 'sans', true],
    ['ios', 2, 'serif', true],
  ] as const)('%s at font scale %s, %s: keeps the line height %s', async (os, fontScale, family, keeps) => {
    const window = Dimensions.get('window');
    jest.replaceProperty(Platform, 'OS', os);
    Dimensions.set({ window: { ...window, fontScale } });
    await render(<Text family={family}>gy</Text>);
    expect(StyleSheet.flatten(screen.getByText('gy').props.style).lineHeight !== undefined).toBe(keeps);
    jest.restoreAllMocks();
    Dimensions.set({ window });
  });

  test('text nested in a serif line follows it, since its line height would set the whole line', async () => {
    const window = Dimensions.get('window');
    jest.replaceProperty(Platform, 'OS', 'android');
    Dimensions.set({ window: { ...window, fontScale: 2 } });
    await render(
      <Text family="serif">
        Aguilar <Text token="small">(R-CA)</Text>
      </Text>,
    );
    expect(StyleSheet.flatten(screen.getByText('(R-CA)').props.style).lineHeight).toBeUndefined();
    jest.restoreAllMocks();
    Dimensions.set({ window });
  });

  test('token, tone, family, weight, num and caps', async () => {
    await render(
      <Text token="title" tone="muted" family="serif" weight={700} num caps style={{ marginTop: 3 }}>
        Title
      </Text>,
    );
    const style = StyleSheet.flatten(screen.getByText('Title').props.style);
    expect(style.color).toBe(colors.light.muted);
    expect(style.fontFamily).toBe(FACES.serif[700]);
    expect(style.fontVariant).toEqual(['tabular-nums', 'lining-nums']);
    expect(style.textTransform).toBe('uppercase');
    expect(style.marginTop).toBe(3);
  });

  test('uses the dark palette in dark mode', async () => {
    scheme.mockReturnValue('dark');
    await render(<Text tone="accent">Dark</Text>);
    expect(StyleSheet.flatten(screen.getByText('Dark').props.style).color).toBe(colors.dark.accent);
    scheme.mockReturnValue('light');
  });

  test('hidden hides it from screen readers; otherwise it does not', async () => {
    await render(
      <>
        <Text hidden>Secret</Text>
        <Text>Shown</Text>
      </>,
    );
    expect(screen.getByText('Secret', { includeHiddenElements: true }).props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.getByText('Secret', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByText('Shown').props.importantForAccessibility).toBeUndefined();
  });

  test('passes through the other props', async () => {
    await render(
      <Text numberOfLines={2} testID="t" accessibilityRole="header" accessibilityLabel="Label">
        x
      </Text>,
    );
    expect(screen.getByTestId('t').props.numberOfLines).toBe(2);
    expect(screen.getByRole('header')).toBeTruthy();
  });
});

describe('Screen', () => {
  test('fills its parent with the page background', async () => {
    await render(
      <Screen style={{ padding: 2 }}>
        <RNText>in</RNText>
      </Screen>,
    );
    const style = StyleSheet.flatten(screen.getByText('in').parent?.props.style);
    expect(style).toMatchObject({ flex: 1, backgroundColor: colors.light.bg, padding: 2 });
  });

  test('works without children or style', async () => {
    const { toJSON } = await render(<Screen />);
    expect(toJSON()).toBeTruthy();
  });
});

describe('useFocusRing', () => {
  test('shows the ring while focused', async () => {
    const { result } = await renderHook(() => useFocusRing());
    expect(result.current.focused).toBe(false);
    expect(result.current.ring).toBeNull();
    await act(async () => result.current.handlers.onFocus());
    expect(result.current.focused).toBe(true);
    expect(result.current.ring).toMatchObject({ outlineWidth: 3, outlineColor: colors.light.accent });
    await act(async () => result.current.handlers.onBlur());
    expect(result.current.ring).toBeNull();
  });
});

describe('the largest scaled size', () => {
  const window = Dimensions.get('window');
  afterEach(() => {
    jest.restoreAllMocks();
  });
  test.each([
    [390, 'body', 48],
    [390, 'display', 48],
    [820, 'body', 96],
    [1180, 'display', 96],
  ] as const)('at %ipx, %s text stops at %ipt', async (width, token, largest) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, width });
    await render(<Text token={token}>Big</Text>);
    const { maxFontSizeMultiplier, style } = screen.getByText('Big').props;
    expect(maxFontSizeMultiplier * StyleSheet.flatten(style).fontSize).toBeCloseTo(largest);
  });

  test('never below the text’s own size, and a component’s own cap wins', async () => {
    expect(textCap(60, 'phone')).toBe(1);
    await render(<Text maxFontSizeMultiplier={1.3}>Capped</Text>);
    expect(screen.getByText('Capped').props.maxFontSizeMultiplier).toBe(1.3);
  });
});

describe('inText', () => {
  test('strings and Text elements flow as one paragraph', async () => {
    await render(<View>{inText(['Saved ', <Text key="a" weight={600}>3</Text>, ' bills'], { tone: 'muted' })}</View>);
    expect(screen.getByText(/Saved/)).toBeTruthy();
  });

  test('accepts RN Text elements too', async () => {
    await render(<View>{inText(<RNText>raw</RNText>)}</View>);
    expect(screen.getByText('raw')).toBeTruthy();
  });

  test('other elements stand on their own, strings around them are wrapped', async () => {
    await render(<View>{inText(['before', <View key="v" testID="box" />, 'after'], { tone: 'danger' })}</View>);
    expect(screen.getByTestId('box')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('before').props.style).color).toBe(colors.light.danger);
    expect(screen.getByText('after')).toBeTruthy();
  });
});

describe('boxChildren', () => {
  test('leaves element children alone', () => {
    const kids = <View testID="k" />;
    expect(boxChildren(kids)).toBe(kids);
  });

  test('passes its props to the wrapping Text', async () => {
    await render(<View>{boxChildren('x', { tone: 'danger' })}</View>);
    expect(StyleSheet.flatten(screen.getByText('x').props.style).color).toBe(colors.light.danger);
  });

  test('wraps bare strings and numbers', async () => {
    await render(<View>{boxChildren(['a', 2])}</View>);
    expect(screen.getByText('a2')).toBeTruthy();
  });
});
