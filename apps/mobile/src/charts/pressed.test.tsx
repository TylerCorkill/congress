import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, View } from 'react-native';
import { act, fireEvent, render, renderWithStore, screen } from '@congress/test-utils/native';
import { holdPress, releasePress } from '@congress/test-utils/fixtures/mobile-helpers';
import type { Scene } from '@congress/core/charts/scene';
import { ChartBox } from './frame';
import { SceneView } from './draw';
import { ChartTipLayer, hideChartTip } from './tip';
import { BarRows, DivergingBars, StateTileMap } from './index';

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('pressed states', () => {
  test('the table toggle dims while a finger is on it', async () => {
    await render(<ChartBox scene={null} onLayout={jest.fn()} table={() => ({ caption: 'c', columns: ['A'], rows: [['x']] })} />);
    const toggle = screen.getByRole('button', { name: 'View as table' });
    expect(flat(toggle).opacity).toBe(1);
    await holdPress(fireEvent, toggle);
    expect(flat(screen.getByRole('button', { name: 'View as table' })).opacity).toBe(0.6);
    // lifting the finger is a press: the table opens
    await releasePress(fireEvent, screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByRole('button', { name: 'Hide table' })).toBeTruthy();
  });

  test('a state tile link dims while pressed', async () => {
    await renderWithStore(<StateTileMap aria-label="map" tiles={[{ code: 'OR', col: 1, row: 1, value: 10, label: 'Oregon', href: '/members?state=OR' }]} />);
    await fireEvent(screen.getByLabelText('map'), 'layout', { nativeEvent: { layout: { width: 900 } } });
    const tile = screen.getByRole('link', { name: 'OR 10. Oregon' });
    expect(flat(tile).opacity).toBeUndefined();
    await holdPress(fireEvent, tile);
    expect(flat(screen.getByRole('link', { name: 'OR 10. Oregon' })).opacity).toBe(0.7);
  });

  test('a pickable bar row that is not selected shades while pressed', async () => {
    await render(<BarRows rows={[{ key: 'a', label: 'Alpha', n: 5, color: 'var(--c-D)' }]} onPick={jest.fn()} />);
    const row = screen.getByRole('button', { name: 'Alpha: 5' });
    expect(flat(row).backgroundColor).toBe('transparent');
    await holdPress(fireEvent, row);
    expect(flat(screen.getByRole('button', { name: 'Alpha: 5' })).backgroundColor).not.toBe('transparent');
  });

  test('DivergingBars needs no middle label', async () => {
    await render(<DivergingBars rows={[{ key: 'x', label: 'Health', left: 1, right: 2 }]} leftLabel="D" rightLabel="R" leftColor="var(--c-D)" rightColor="var(--c-R)" />);
    expect(screen.getByLabelText('Health: D 1, R 2')).toBeTruthy();
  });
});

// Two rects 5pt apart (A is bigger) and a third that straddles nothing.
const near = (x: number, w: number, target: number) => ({ kind: 'rect' as const, x, y: 0, width: w, height: 20, target });
const pair: Scene<string> = {
  w: 200,
  h: 40,
  label: 'pair',
  marks: [near(0, 20, 0), near(25, 10, 1)],
  targets: [
    { tip: [{ text: 'A' }], pick: 'a' },
    { tip: [{ text: 'B' }], pick: 'b' },
  ],
};

describe('chart taps between two marks', () => {
  afterEach(async () => {
    await act(() => hideChartTip());
  });
  const tap = (x: number) => fireEvent.press(screen.getByTestId('wrap').children[0] as never, { nativeEvent: { locationX: x, locationY: 10, pageX: x, pageY: 200 } });
  const mount = () =>
    render(
      <ChartTipLayer>
        <View testID="wrap">
          <SceneView scene={pair} onPick={jest.fn()} />
        </View>
      </ChartTipLayer>,
    );

  test('the nearer mark wins, wherever it comes in the list', async () => {
    await mount();
    await tap(22); // 2 from A, 3 from B
    expect(screen.getByText('A')).toBeTruthy();
    await tap(24); // 4 from A, 1 from B
    expect(screen.getByText('B')).toBeTruthy();
  });

  test('equally near: the smaller mark wins', async () => {
    await mount();
    await tap(22.5);
    expect(screen.getByText('B')).toBeTruthy();
  });

  test('the tip action dims while pressed', async () => {
    await mount();
    await tap(10);
    const action = screen.getByText('Open →').parent!;
    expect(flat(action).opacity).toBe(1);
    await holdPress(fireEvent, action);
    expect(flat(screen.getByText('Open →').parent!).opacity).toBe(0.75);
  });
});
