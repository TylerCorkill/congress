import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Platform, StyleSheet, Text as RNText, useColorScheme } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { ErrorBox, Notice } from './Notice.native';
import { colors } from './tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
const scheme = jest.mocked(useColorScheme);

const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

const alerts = (json: unknown): number => {
  if (!json || typeof json !== 'object') return 0;
  if (Array.isArray(json)) return json.reduce((n: number, c) => n + alerts(c), 0);
  const node = json as { props: Record<string, unknown>; children?: unknown };
  return (node.props.accessibilityRole === 'alert' ? 1 : 0) + alerts(node.children);
};
const regions = (json: unknown): number => {
  if (!json || typeof json !== 'object') return 0;
  if (Array.isArray(json)) return json.reduce((n: number, c) => n + regions(c), 0);
  const node = json as { props: Record<string, unknown>; children?: unknown };
  return (node.props.accessibilityLiveRegion ? 1 : 0) + regions(node.children);
};
// The box is the one element with a live region, above the Text and its wrapper.
const boxOf = (text: string) => screen.getByText(text).parent!.parent!;

describe('Notice', () => {
  test.each([undefined, 'info', 'warning', 'success'] as const)('an ordinary notice (tone %s) is a polite summary with no tint and no alert', async (tone) => {
    const { toJSON } = await render(<Notice tone={tone}>Msg</Notice>);
    const n = boxOf('Msg');
    expect(n.props.accessibilityRole).toBe('summary');
    expect(n.props.accessibilityLiveRegion).toBe('polite');
    expect(flat(n)).toMatchObject({ backgroundColor: colors.light.surface, borderColor: colors.light.borderStrong, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 16 });
    expect(flat(n).borderRadius).toBeUndefined();
    expect(flat(screen.getByText('Msg')).color).toBe(colors.light.text);
    expect(alerts(toJSON())).toBe(0);
  });

  test.each([
    ['urgent', <Notice key="u" urgent>bad</Notice>],
    ['the danger tone', <Notice key="d" tone="danger">bad</Notice>],
    ['an ErrorBox', <ErrorBox key="e">bad</ErrorBox>],
  ])('%s is exactly one assertive alert, with no live region inside', async (_name, el) => {
    const { toJSON } = await render(el);
    expect(boxOf('bad').props.accessibilityLiveRegion).toBe('assertive');
    expect(alerts(toJSON())).toBe(1);
    expect(regions(toJSON())).toBe(1);
    expect(flat(boxOf('bad')).backgroundColor).toBe(colors.light.surface);
    expect(flat(screen.getByText('bad')).color).toBe(colors.light.text);
  });

  test('urgent overrides the tone', async () => {
    const { toJSON } = await render(
      <Notice tone="danger" urgent={false} style={{ marginTop: 2 }}>
        calm
      </Notice>,
    );
    expect(alerts(toJSON())).toBe(0);
    expect(flat(boxOf('calm')).marginTop).toBe(2);
  });

  test('a bold title over the text and the action under it', async () => {
    await render(
      <Notice title="Heads up" action={<RNText>Go</RNText>}>
        body
      </Notice>,
    );
    expect(flat(screen.getByText('Heads up')).fontFamily).toContain('700');
    expect(screen.getByText('body')).toBeTruthy();
    expect(screen.getByText('Go')).toBeTruthy();
  });

  test('a title alone draws no body', async () => {
    const { toJSON } = await render(<Notice title="Only" />);
    expect((toJSON() as { children: unknown[] }).children).toHaveLength(1);
  });

  test('is dark in the dark theme', async () => {
    scheme.mockReturnValue('dark');
    await render(<Notice>Msg</Notice>);
    expect(flat(boxOf('Msg')).backgroundColor).toBe(colors.dark.surface);
    scheme.mockReturnValue('light');
  });
});

describe('VoiceOver', () => {
  const os = Platform.OS;
  const announce = () => jest.mocked(AccessibilityInfo.announceForAccessibility);
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announce().mockClear();
    Platform.OS = 'ios';
  });
  afterEach(() => {
    jest.restoreAllMocks();
    Platform.OS = os;
  });

  test('an urgent notice is announced, title and text together, when it appears and when its text changes', async () => {
    const { rerender } = await render(
      <ErrorBox title="Could not load" action={<RNText>Try again</RNText>}>
        Failed
      </ErrorBox>,
    );
    expect(announce().mock.calls).toEqual([['Could not load, Failed']]);
    await rerender(<ErrorBox title="Could not load">Failed</ErrorBox>);
    expect(announce()).toHaveBeenCalledTimes(1);
    await rerender(<ErrorBox title="Could not load">Timed out</ErrorBox>);
    expect(announce()).toHaveBeenLastCalledWith('Could not load, Timed out');
    expect(announce()).toHaveBeenCalledTimes(2);
  });

  test('a notice that becomes urgent is announced then; text in elements is read', async () => {
    const { rerender } = await render(<Notice>Slow down</Notice>);
    expect(announce()).not.toHaveBeenCalled();
    await rerender(
      <Notice urgent>
        <RNText>Slow down</RNText>
      </Notice>,
    );
    expect(announce().mock.calls).toEqual([['Slow down']]);
  });

  test('nothing for an ordinary notice, or an urgent one with no text', async () => {
    await render(
      <>
        <Notice title="Heads up">body</Notice>
        <Notice urgent />
      </>,
    );
    expect(announce()).not.toHaveBeenCalled();
  });

  test('Android relies on the live region', async () => {
    Platform.OS = 'android';
    await render(<ErrorBox>Failed</ErrorBox>);
    expect(announce()).not.toHaveBeenCalled();
  });
});

describe('ErrorBox', () => {
  test('16px around the box, no warning mark, with an optional title and action', async () => {
    await render(
      <ErrorBox title="Could not load" action={<RNText>Try again</RNText>} style={{ marginTop: 1 }}>
        Failed
      </ErrorBox>,
    );
    expect(flat(boxOf('Failed'))).toMatchObject({ margin: 16, marginTop: 1 });
    expect(screen.getByText('Could not load')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.queryByText('⚠', { exact: false, includeHiddenElements: true })).toBeNull();
  });
});
