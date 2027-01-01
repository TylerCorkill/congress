import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { DivergingBars } from './DivergingBars.native';
import { colors } from './tokens.generated';

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });
afterEach(() => setWindow(390));

const rows = [
  { key: 'health', label: 'Health', left: 12, right: 8 },
  { key: 'tax', label: 'Taxes', left: 0, right: 1500 },
];
const props = { rows, leftLabel: 'Democrats', rightLabel: 'Republicans', leftColor: 'var(--dem)', rightColor: '#ff0000', caption: 'Bills by area' };

describe('DivergingBars (phone)', () => {
  test('each row is one element reading both counts', async () => {
    setWindow(390);
    await render(<DivergingBars {...props} />);
    expect(screen.getByLabelText('Bills by area')).toBeTruthy();
    expect(screen.getByLabelText('Health: Democrats 12, Republicans 8')).toBeTruthy();
    expect(screen.getByLabelText('Taxes: Democrats 0, Republicans 1,500')).toBeTruthy();
  });

  test('square bars in the resolved colours on one scale, a 2px floor and none for 0; the middle label is not shown', async () => {
    setWindow(390);
    await render(<DivergingBars {...props} middleLabel="Area" />);
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain(colors.light.dem);
    // three bars: Taxes has no Democrats
    expect(json.split('"minWidth":2,')).toHaveLength(4);
    expect(json).toContain(`"width":"${(12 / 1500) * 100}%"`);
    expect(json).toContain('"width":"100%"');
    expect(json).not.toContain('Radius');
    expect(screen.queryByText('Area', { includeHiddenElements: true })).toBeNull();
  });

  test('a hairline over each row', async () => {
    setWindow(390);
    await render(<DivergingBars {...props} />);
    expect(StyleSheet.flatten(screen.getByLabelText('Health: Democrats 12, Republicans 8').props.style)).toMatchObject({ borderTopWidth: 1, borderTopColor: colors.light.border });
  });
});

describe('DivergingBars (wide)', () => {
  test('large text stacks the label over the bars', async () => {
    Dimensions.set({ window: { width: 900, height: 800, scale: 2, fontScale: 2 } });
    await render(<DivergingBars {...props} middleLabel="Area" />);
    expect(screen.queryByText('Area', { includeHiddenElements: true })).toBeNull();
  });

  test('shows the middle label and the same accessible rows', async () => {
    setWindow(900);
    await render(<DivergingBars {...props} middleLabel="Area" />);
    expect(screen.getByText('Area', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Health: Democrats 12, Republicans 8')).toBeTruthy();
  });

  test('default middle label is empty; no caption is fine', async () => {
    setWindow(900);
    await render(<DivergingBars {...props} caption={undefined} style={{ marginTop: 1 }} />);
    expect(screen.getByText('Health')).toBeTruthy();
  });
});
