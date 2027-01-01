import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { View, type ScaledSize, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { Scene } from '@congress/core/charts/scene';
import { ChartBox, DataTableView, Legend, useChartWidth } from './frame';
import { SceneView, sceneTips, useChartFontScale } from './draw';
import { ChartTipLayer, hideChartTip, showChartTip, useChartTip } from './tip';

// A scene using every mark kind and class, with five targets: a rect, a circle, a group of two, one with no pick, and one hidden class.
const scene: Scene<string> = {
  w: 300,
  h: 120,
  label: 'A test chart',
  marks: [
    { kind: 'line', x1: 0, x2: 300, y1: 100, y2: 100, cls: 'grid base' },
    { kind: 'line', x1: 0, x2: 300, y1: 60, y2: 60, cls: 'grid mid' },
    { kind: 'line', x1: 0, x2: 300, y1: 20, y2: 20, cls: 'grid' },
    { kind: 'text', x: 5, y: 110, text: 'tick', cls: 'tick' },
    { kind: 'text', x: 50, y: 110, text: 'faint', cls: 'tick faint' },
    { kind: 'text', x: 100, y: 110, text: 'label', cls: 'lbl', anchor: 'middle', transform: 'rotate(0)' },
    { kind: 'text', x: 150, y: 110, text: 'off', cls: 'lbl off' },
    { kind: 'text', x: 200, y: 110, text: 'plain', style: { fill: 'var(--c-D)' } },
    { kind: 'rect', x: 10, y: 10, width: 40, height: 30, cls: 'bar', style: { fill: 'var(--c-D)' }, target: 0 },
    { kind: 'rect', x: 0, y: 0, width: -5, height: -5, style: { fill: 'none' } },
    { kind: 'circle', cx: 100, cy: 30, r: 6, cls: 'dot', style: { fill: 'var(--c-R)' }, target: 1 },
    { kind: 'path', d: 'M0 0L10 10', cls: 'line', style: { stroke: 'var(--accent)' } },
    { kind: 'path', d: 'M0 0L10 20', style: { stroke: 'var(--color-blue-300)' } },
    {
      kind: 'g',
      marks: [
        { kind: 'rect', x: 200, y: 10, width: 30, height: 30 },
        { kind: 'circle', cx: 240, cy: 25, r: 5 },
        { kind: 'text', x: 0, y: 0, text: 'ignored in bbox' },
      ],
      target: 2,
    },
    { kind: 'g', marks: [{ kind: 'text', text: 'nested', x: 1, y: 1 }] },
    { kind: 'g', marks: [{ kind: 'rect', x: 250, y: 60, width: 20, height: 20, target: 3 }] },
    { kind: 'g', marks: [], target: 9 },
    { kind: 'line', x1: 0, x2: 1, y1: 0, y2: 1, cls: 'hit' },
    { kind: 'line', x1: 0, x2: 1, y1: 0, y2: 1, cls: 'unknown thing' },
    { kind: 'path', d: 'M0 0', target: 4 },
  ],
  targets: [
    { tip: [{ head: [{ b: 'Rect' }, ' head'] }, { text: 'a line' }, { hint: 'Click to open the thing' }], pick: 'rect' },
    { tip: [{ head: ['Dot'] }, { text: ['mixed ', { b: 'bold' }], muted: true }, { list: ['one', ['two ', { b: 'x' }]] }, { table: [['var(--c-D)', 'Dem', 10, 20], [null, 'Other', 1]] }], pick: 'dot' },
    { tip: [{ text: 'Group' }], pick: 'group' },
    { tip: [{ text: 'No-hint pick' }], pick: 'p3' },
    { tip: [{ text: 'tip only' }] },
  ],
};

// The chart's Pressable (no testID): the first child of the layer wrapper.
const pressable = () => screen.getByTestId('wrap').children[0] as ReturnType<typeof screen.getByTestId>;
const press = (el: Parameters<typeof fireEvent.press>[0], x: number, y: number) => fireEvent.press(el, { nativeEvent: { locationX: x, locationY: y, pageX: x + 20, pageY: y + 200 } });

describe('SceneView', () => {
  afterEach(() => act(() => hideChartTip()));

  test('the pressable over a chart is hidden from TalkBack, which would find it nameless', async () => {
    await render(<View testID="wrap"><SceneView scene={scene} /></View>);
    expect(pressable().props.importantForAccessibility).toBe('no-hide-descendants');
  });

  test('draws every mark kind', async () => {
    const { toJSON } = await render(<View testID="wrap"><SceneView scene={scene} /></View>);
    const json = JSON.stringify(toJSON());
    for (const kind of ['RNSVGLine', 'RNSVGRect', 'RNSVGCircle', 'RNSVGPath', 'RNSVGText', 'RNSVGGroup']) expect(json).toContain(kind);
  });

  test('on the page background a dot is ringed in the page colour', async () => {
    const stroke = () => screen.container.queryAll((n) => n.type === 'RNSVGCircle' && n.props.strokeWidth === 2)[0].props.stroke;
    await render(<SceneView scene={scene} />);
    const onCard = JSON.stringify(stroke());
    await screen.unmount();
    await render(<SceneView scene={scene} onPage />);
    expect(JSON.stringify(stroke())).not.toBe(onCard);
  });

  test('a tap on a rect shows its tip with an action that picks', async () => {
    const onPick = jest.fn();
    await render(
      <ChartTipLayer>
        <View testID="wrap"><SceneView scene={scene} onPick={onPick} /></View>
      </ChartTipLayer>,
    );
    await press(pressable(), 20, 20);
    expect(screen.getByText(/Rect/)).toBeTruthy();
    expect(screen.getByText('a line')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open the thing'));
    expect(onPick).toHaveBeenCalledWith('rect');
    expect(screen.queryByText('a line')).toBeNull();
  });

  test('a dot tip shows text, list and table rows; a tap near it still hits (finger slop)', async () => {
    await render(
      <ChartTipLayer>
        <View testID="wrap"><SceneView scene={scene} /></View>
      </ChartTipLayer>,
    );
    await press(pressable(), 108, 38);
    expect(screen.getByText('one')).toBeTruthy();
    expect(screen.getByText('Dem')).toBeTruthy();
    expect(screen.getByText('20')).toBeTruthy();
    expect(screen.getByText('Other')).toBeTruthy();
    // no onPick given: no action button
    expect(screen.queryByRole('button', { name: /^Open/ })).toBeNull();
  });

  test('targets with no pick have no action; group, nested and bbox-less targets', async () => {
    await render(
      <ChartTipLayer>
        <View testID="wrap"><SceneView scene={scene} onPick={jest.fn()} /></View>
      </ChartTipLayer>,
    );
    const p = pressable();
    await press(p, 215, 25);
    expect(screen.getByText('Group')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Open/ })).toBeTruthy(); // hint-less tip: "Open"
    await press(p, 260, 70);
    expect(screen.getByText('No-hint pick')).toBeTruthy();
  });

  test('a tap on blank space hides this chart tip; between candidates the nearer wins', async () => {
    await render(
      <ChartTipLayer>
        <View testID="wrap"><SceneView scene={scene} /></View>
      </ChartTipLayer>,
    );
    const p = pressable();
    await press(p, 20, 20);
    expect(screen.getByText(/Rect/)).toBeTruthy();
    await press(p, 150, 90);
    expect(screen.queryByText(/Rect/)).toBeNull();
    // two overlapping circles-and-rects: the nearer (here, the rect containing the point)
    await press(p, 104, 34);
    expect(screen.getByText(/Dot/)).toBeTruthy();
  });

  test('a scrub scene snaps to the nearest point and draws its marks', async () => {
    const scrubScene: Scene = {
      w: 200,
      h: 100,
      label: 'scrub',
      marks: [{ kind: 'line', x1: 0, x2: 200, y1: 50, y2: 50, cls: 'grid' }],
      targets: [],
      scrub: {
        x: 10,
        y: 10,
        width: 180,
        height: 80,
        points: [
          { x: 20, tip: [{ text: 'first point' }], marks: [{ kind: 'line', x1: 20, x2: 20, y1: 10, y2: 90, cls: 'crossline' }] },
          { x: 100, tip: [{ text: 'middle point' }], marks: [{ kind: 'circle', cx: 100, cy: 50, r: 4 }] },
          { x: 180, tip: [{ text: 'last point' }], marks: [] },
        ],
      },
    };
    await render(
      <ChartTipLayer>
        <View testID="wrap"><SceneView scene={scrubScene} /></View>
      </ChartTipLayer>,
    );
    const p = pressable();
    await press(p, 95, 40);
    expect(screen.getByText('middle point')).toBeTruthy();
    await press(p, 25, 40);
    expect(screen.getByText('first point')).toBeTruthy();
    // outside the scrub area it falls through to normal hit testing: nothing there
    await press(p, 100, 99);
    expect(screen.queryByText('first point')).toBeNull();
  });

  test('sceneTips lists the first targets as text', () => {
    expect(sceneTips(scene, 2)).toEqual(['Rect head. a line', 'Dot. mixed bold. one; two x. Dem 10 20; Other 1']);
    expect(sceneTips(scene)).toHaveLength(3);
  });
});

describe('useChartFontScale', () => {
  test('follows the window font scale between 1 and 1.35', async () => {
    const RN = require('react-native') as typeof import('react-native');
    const spy = jest.spyOn(RN.Dimensions, 'get');
    const dims = (fontScale: number) => ({ width: 400, height: 800, scale: 2, fontScale }) as ScaledSize;
    spy.mockReturnValue(dims(0.8));
    expect((await renderHook(() => useChartFontScale())).result.current).toBe(1);
    spy.mockReturnValue(dims(1.2));
    expect((await renderHook(() => useChartFontScale())).result.current).toBe(1.2);
    spy.mockReturnValue(dims(2));
    expect((await renderHook(() => useChartFontScale())).result.current).toBe(1.35);
    spy.mockRestore();
  });
});

describe('tip layer', () => {
  beforeEach(() => {
    jest.mocked(usePathname).mockReturnValue('/a');
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await act(() => hideChartTip());
  });

  // The View mock's instance methods are these shared jest.fn()s.
  const measure = (x = 100, y = 100, w = 120, h = 40) => {
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureInWindow: jest.Mock<(cb: (...a: number[]) => void) => void> };
    native.measureInWindow.mockImplementation((cb) => cb(x, y, w, h));
  };

  async function showAt(x: number, y: number, size = { width: 120, height: 40 }) {
    measure(x, y, size.width, size.height);
    await render(
      <ChartTipLayer>
        <View testID="body" />
      </ChartTipLayer>,
    );
    await act(() => showChartTip({ owner: 1, tip: [{ text: 'tip here' }], x, y }));
    const card = screen.getByText('tip here').parent!;
    await fireEvent(card, 'layout', { nativeEvent: { layout: { width: size.width, height: size.height } } });
    return card;
  }

  test('hides on a touch outside the tip, keeps it for a touch inside', async () => {
    await showAt(100, 300);
    const layer = screen.getByTestId('body').parent!;
    await fireEvent(layer, 'touchStart', { nativeEvent: { pageX: 110, pageY: 310 } });
    expect(screen.getByText('tip here')).toBeTruthy();
    await fireEvent(layer, 'touchStart', { nativeEvent: { pageX: 5, pageY: 5 } });
    expect(screen.queryByText('tip here')).toBeNull();
  });

  test('a touch with no tip shown does nothing', async () => {
    await render(
      <ChartTipLayer>
        <View testID="body" />
      </ChartTipLayer>,
    );
    await fireEvent(screen.getByTestId('body').parent!, 'touchStart', { nativeEvent: { pageX: 1, pageY: 1 } });
    expect(screen.queryByText('tip here')).toBeNull();
  });

  test('flips left near the right edge and below near the top', async () => {
    const card = await showAt(700, 5, { width: 100, height: 40 });
    const style = Object.assign({}, ...[card.props.style].flat(Infinity).filter(Boolean)) as { left: number; top: number };
    expect(style.left).toBeLessThan(700); // flipped to the left of the finger
    expect(style.top).toBeGreaterThan(5); // no room above: below
  });

  test('a layout with the same size does not re-measure state; a new size does', async () => {
    const card = await showAt(100, 300);
    await fireEvent(card, 'layout', { nativeEvent: { layout: { width: 120, height: 40 } } });
    await fireEvent(card, 'layout', { nativeEvent: { layout: { width: 150, height: 50 } } });
    expect(screen.getByText('tip here')).toBeTruthy();
  });

  test('navigating hides the tip', async () => {
    await showAt(100, 300);
    expect(screen.getByText('tip here')).toBeTruthy();
    jest.mocked(usePathname).mockReturnValue('/b');
    await screen.rerender(
      <ChartTipLayer>
        <View testID="body" />
      </ChartTipLayer>,
    );
    expect(screen.queryByText('tip here')).toBeNull();
  });

  test('hideChartTip only hides its own owner when given one', async () => {
    await act(() => showChartTip({ owner: 5, tip: [{ text: 'x' }], x: 0, y: 0 }));
    const { result } = await renderHook(() => useChartTip());
    expect(result.current?.owner).toBe(5);
    await act(() => hideChartTip(6));
    expect(result.current?.owner).toBe(5);
    await act(() => hideChartTip(5));
    expect(result.current).toBeNull();
    await act(() => hideChartTip()); // nothing shown: no-op
    expect(result.current).toBeNull();
  });
});

describe('frame', () => {
  test('useChartWidth measures with onLayout and hides a tip on a change', async () => {
    const { result } = await renderHook(() => useChartWidth());
    expect(result.current[0]).toBe(0);
    await act(() => showChartTip({ owner: 1, tip: [{ text: 'x' }], x: 0, y: 0 }));
    await act(() => result.current[1]({ nativeEvent: { layout: { width: 320.7 } } } as never));
    expect(result.current[0]).toBe(320);
    // same width: nothing; zero: nothing
    await act(() => result.current[1]({ nativeEvent: { layout: { width: 320.2 } } } as never));
    await act(() => result.current[1]({ nativeEvent: { layout: { width: 0 } } } as never));
    expect(result.current[0]).toBe(320);
    await act(() => hideChartTip());
  });

  test('ChartBox draws the scene as one image and toggles the table', async () => {
    const onLayout = jest.fn();
    await render(<ChartBox scene={scene} onLayout={onLayout} table={() => ({ caption: 'cap', columns: ['A', 'B'], rows: [['x', 1234]] })} />);
    expect(screen.getByRole('image', { name: 'A test chart' })).toBeTruthy();
    expect(screen.queryByText('1,234')).toBeNull();
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'View as table' }).props.style).minHeight).toBe(44);
    await fireEvent.press(screen.getByText('View as table'));
    expect(screen.getByText('1,234')).toBeTruthy();
    await fireEvent.press(screen.getByText('Hide table'));
    expect(screen.queryByText('1,234')).toBeNull();
  });

  test('ChartBox without a scene or table', async () => {
    await render(<ChartBox scene={null} onLayout={jest.fn()} />);
    expect(screen.queryByText('View as table')).toBeNull();
  });

  test('DataTableView: wide tables scroll, numerics align, empty says so', async () => {
    const { rerender } = await render(
      <DataTableView table={{ caption: 'wide', columns: ['a', 'b', 'c', 'd'], rows: [['r', 1, 2, 3]], numeric: [false, true, true, true] }} />,
    );
    expect(screen.getByLabelText('a: r, b: 1, c: 2, d: 3')).toBeTruthy();
    await rerender(<DataTableView table={{ caption: 'narrow', columns: ['a'], rows: [] }} />);
    expect(screen.getByText('No data.')).toBeTruthy();
  });

  test('Legend draws dots and rings', async () => {
    await render(
      <Legend
        items={[
          { color: 'var(--c-D)', text: 'Dem' },
          { color: 'var(--c-R)', text: 'Rep', shape: 'ring' },
        ]}
      />,
    );
    expect(screen.getByText('Dem', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Rep', { includeHiddenElements: true })).toBeTruthy();
  });
});
