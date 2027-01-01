import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { LoadingRows } from './LoadingRows.native';
import { colors } from './tokens.generated';

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });
const flat = (n: unknown) => StyleSheet.flatten((n as { props: { style?: never } }).props.style) as Record<string, unknown>;
const HIDDEN = { includeHiddenElements: true };
const rows = () => screen.queryAllByTestId('loading-row', HIDDEN);
const os = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  setWindow(390);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  Platform.OS = os;
  setWindow(390);
});

describe('LoadingRows', () => {
  test('four rows by default, hidden from screen readers; the label is a polite live region', async () => {
    await render(<LoadingRows label="Loading bills" style={{ marginTop: 1 }} />);
    expect(rows()).toHaveLength(4);
    expect(screen.queryAllByTestId('loading-row')).toHaveLength(0);
    expect(rows()[0].props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    expect(flat(rows()[0])).toMatchObject({ flexDirection: 'column', borderTopWidth: 1, borderTopColor: colors.light.border });
    expect(screen.getByText('Loading bills').parent?.props.accessibilityLiveRegion).toBe('polite');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Loading bills');
  });

  test('a custom number of rows, and none but the label at 0', async () => {
    const { rerender } = await render(<LoadingRows rows={7} label="Loading" />);
    expect(rows()).toHaveLength(7);
    await rerender(<LoadingRows rows={0} label="Loading" />);
    expect(rows()).toHaveLength(0);
    expect(screen.getByText('Loading')).toBeTruthy();
  });

  test('Android relies on the live region', async () => {
    Platform.OS = 'android';
    await render(<LoadingRows label="Loading" />);
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  test.each([
    [820, 128, 130],
    [1200, 150, 330],
  ])('at %ipt the rows have three columns', async (width, number, date) => {
    setWindow(width);
    await render(<LoadingRows rows={1} label="Loading" />);
    const [row] = rows();
    expect(flat(row).flexDirection).toBe('row');
    const [first, , last] = row.children;
    expect(flat(first).width).toBe(number);
    expect(flat(last).width).toBe(date);
  });
});
