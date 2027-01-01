import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';
import { act, fireEvent, render, screen, within } from '@congress/test-utils/render';
import type { Scene, Tip } from '@congress/core/charts/scene';
import { ChartFrame, DataTableToggle, Legend, Svg, TipTable, legendOf, tipProps, useWidth } from './core';
import { SceneSvg, TipView } from './draw';
import { TooltipLayer, hideTip, showTip } from './tooltip';

afterEach(() => act(() => hideTip()));

const rect = (r: Partial<DOMRect>) => jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}), ...r });

describe('tooltip', () => {
  test('showTip draws the tooltip at the pointer and hideTip removes it', () => {
    render(<TooltipLayer />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => showTip('hello', { clientX: 100, clientY: 50 }));
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('hello');
    expect(tip).toHaveStyle({ left: '114px', top: '64px' });
    act(() => hideTip());
    expect(screen.queryByRole('tooltip')).toBeNull();
    // hiding twice is harmless
    act(() => hideTip());
  });

  test('it flips left and up near the right and bottom edges, and stays inside the left/top', () => {
    Object.defineProperty(window, 'innerWidth', { value: 500, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 400, configurable: true });
    const spy = rect({ width: 100, height: 40 });
    try {
      render(<TooltipLayer />);
      act(() => showTip('edge', { clientX: 480, clientY: 390 }));
      expect(screen.getByRole('tooltip')).toHaveStyle({ left: '366px', top: '336px' });
      act(() => showTip('corner', { clientX: 2, clientY: 2 }));
      expect(screen.getByRole('tooltip')).toHaveStyle({ left: '16px', top: '16px' });
      act(() => showTip('flip-past-origin', { clientX: 450, clientY: 5 }));
      expect(screen.getByRole('tooltip')).toHaveStyle({ left: '336px' });
    } finally {
      spy.mockRestore();
    }
  });

  test('hides on scroll and when the path changes', () => {
    const { rerender } = render(<TooltipLayer />);
    act(() => showTip('x', { clientX: 1, clientY: 1 }));
    act(() => void fireEvent.scroll(window));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => showTip('y', { clientX: 1, clientY: 1 }));
    jest.mocked(usePathname).mockReturnValue('/elsewhere');
    rerender(<TooltipLayer />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    jest.mocked(usePathname).mockReturnValue('/');
  });
});

describe('core', () => {
  test('useWidth measures the container, remeasures on resize and hides the tooltip when it changes', () => {
    function Probe() {
      const [ref, w] = useWidth<HTMLDivElement>();
      return <div ref={ref}>{w}</div>;
    }
    render(<Probe />);
    expect(screen.getByText('600')).toBeInTheDocument();
    const orig = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')!;
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 320 });
    try {
      act(() => (ResizeObserver as unknown as { trigger: (w: number, h: number) => void }).trigger(0, 0));
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', orig);
    }
    expect(screen.getByText('320')).toBeInTheDocument();
    // a measurement of zero keeps the old width
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 0 });
    try {
      act(() => (ResizeObserver as unknown as { trigger: (w: number, h: number) => void }).trigger(0, 0));
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', orig);
    }
    expect(screen.getByText('320')).toBeInTheDocument();
  });

  test('useWidth does nothing when the ref is never attached', () => {
    function Probe() {
      const [, w] = useWidth<HTMLDivElement>();
      return <p>w {w}</p>;
    }
    render(<Probe />);
    expect(screen.getByText('w 0')).toBeInTheDocument();
  });

  test('useWidth disconnects on unmount', () => {
    function Probe() {
      const [ref] = useWidth<HTMLDivElement>();
      return <div ref={ref} />;
    }
    const { unmount } = render(<Probe />);
    expect(() => unmount()).not.toThrow();
  });

  test('ChartFrame draws at the measured width and toggles its data table', async () => {
    const user = userEvent.setup();
    const draw = jest.fn((w: number) => <p>width {w}</p>);
    render(<ChartFrame name="party-map" draw={draw} table={() => ({ caption: 'Cap', columns: ['A', 'B'], rows: [['x', 1234], ['y', 2]], numeric: [false, true] })} className="extra" />);
    expect(screen.getByText('width 600')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Show data table' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    const region = screen.getByRole('region', { name: 'Cap' });
    expect(within(region).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['A', 'B']);
    expect(within(region).getByText('1,234')).toHaveClass('text-right');
    expect(screen.getByRole('button', { name: 'Hide data table' })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Hide data table' }));
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('ChartFrame without a table has no toggle; an empty table says so', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChartFrame name="party-map" draw={() => <p>x</p>} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<DataTableToggle name="party-map" table={() => ({ caption: 'Empty', columns: ['A'], rows: [] })} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByText('No data.')).toBeInTheDocument();
  });

  test('Svg, tipProps, Legend, legendOf and TipTable', async () => {
    const { container } = render(<Svg w={10} h={20} label="A chart">{null}</Svg>);
    expect(screen.getByRole('img', { name: 'A chart' })).toHaveAttribute('viewBox', '0 0 10 20');
    expect(container).toBeTruthy();

    const onClick = jest.fn();
    expect(tipProps('t')).not.toHaveProperty('onClick');
    const props = tipProps('t', onClick);
    expect(props.onClick).toBe(onClick);
    expect(props.style).toEqual({ cursor: 'pointer' });

    expect(legendOf([{ color: 'red', text: 'a' }, { color: 'blue', text: 'b', shape: 'ring' }])).toEqual([
      ['red', 'a'],
      ['transparent', 'b', { boxShadow: 'inset 0 0 0 2px blue' }],
    ]);
    expect(legendOf([{ color: 'red', text: 'c', shape: 'cross' }])).toEqual([['red', 'c', { borderRadius: 0, clipPath: expect.stringMatching(/^polygon\(/) }]]);
    expect(legendOf([{ color: 'red', text: 'd', shape: 'square' }])).toEqual([['red', 'd', { borderRadius: 0, width: 14, height: 14 }]]);
    render(<Legend items={[['red', 'Red'], ['blue', 'Blue', { opacity: 0.5 }]]} />);
    expect(screen.getByText('Blue').querySelector('i')).toHaveStyle({ opacity: '0.5' });

    render(<TipTable rows={[['red', 'Dem', 10], [null, 'Total', 20]]} />);
    const rows = screen.getAllByRole('row');
    expect(rows[0].querySelector('i')).not.toBeNull();
    expect(rows[1].querySelector('i')).toBeNull();
  });
});

const tip: Tip = [{ head: [{ b: 'Roll 12' }, ' · Jan 3'] }, { text: 'plain' }, { text: [{ b: 'bold' }, ' mixed'], muted: true }, { list: ['one', ['two ', { b: '2' }]] }, { table: [['red', 'D', 5]] }, { hint: 'Click to open' }];

describe('TipView', () => {
  test('renders every block type', () => {
    const { container } = render(<TipView tip={tip} />);
    expect(container).toHaveTextContent('Roll 12 · Jan 3');
    expect(container.querySelector('.muted')).toHaveTextContent('bold mixed');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['one', 'two 2']);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Click to open')).toHaveClass('muted');
  });
});

describe('SceneSvg', () => {
  const scene: Scene<string> = {
    w: 200,
    h: 100,
    label: 'Scene',
    marks: [
      { kind: 'line', x1: 0, x2: 10, y1: 0, y2: 0, cls: 'grid' },
      { kind: 'rect', x: 0, y: 0, width: 5, height: 5, rx: 1, target: 0 },
      { kind: 'circle', cx: 5, cy: 5, r: 2, target: 1, style: { fill: 'red' } },
      { kind: 'path', d: 'M0 0L1 1' },
      { kind: 'text', x: 1, y: 2, text: 'label', anchor: 'middle', transform: 'rotate(1)' },
      { kind: 'g', marks: [{ kind: 'line', x1: 0, x2: 1, y1: 0, y2: 1 }], hidden: true },
      { kind: 'g', marks: [], style: { opacity: 0.5 } },
    ],
    targets: [{ tip, pick: 'picked' }, { tip: [{ text: 'only a tip' }] }],
  };

  test('draws each mark kind', () => {
    const { container } = render(<SceneSvg name="party-map" scene={scene} />);
    const svg = screen.getByRole('img', { name: 'Scene' });
    expect(svg.querySelector('line.grid')).not.toBeNull();
    expect(svg.querySelector('rect')).toHaveAttribute('rx', '1');
    expect(svg.querySelector('circle')).toHaveStyle({ fill: 'red' });
    expect(svg.querySelector('path')).toHaveAttribute('d', 'M0 0L1 1');
    expect(within(container).getByText('label')).toHaveAttribute('text-anchor', 'middle');
    expect(svg.querySelector('g[aria-hidden=true]')).not.toBeNull();
  });

  test('hovering a target shows its tip; leaving hides it; picking needs onPick', async () => {
    const onPick = jest.fn();
    render(
      <>
        <TooltipLayer />
        <SceneSvg name="party-map" scene={scene} onPick={onPick} />
      </>,
    );
    const svg = screen.getByRole('img');
    const r = svg.querySelector('rect')!;
    fireEvent.pointerMove(r, { clientX: 10, clientY: 10 });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Roll 12');
    fireEvent.click(r);
    expect(onPick).toHaveBeenCalledWith('picked');
    expect(r).toHaveStyle({ cursor: 'pointer' });
    fireEvent.pointerLeave(r);
    expect(screen.queryByRole('tooltip')).toBeNull();
    // a tip-only target has no click action
    const c = svg.querySelector('circle')!;
    fireEvent.pointerMove(c, { clientX: 1, clientY: 1 });
    expect(screen.getByRole('tooltip')).toHaveTextContent('only a tip');
    fireEvent.click(c);
    expect(onPick).toHaveBeenCalledTimes(1);
    fireEvent.pointerLeave(svg);
  });

  test('without onPick a picked target is tip-only', () => {
    render(<SceneSvg name="party-map" scene={scene} />);
    const r = screen.getByRole('img').querySelector('rect')!;
    fireEvent.click(r);
    expect(r).not.toHaveStyle({ cursor: 'pointer' });
  });

  test('a scrub crosshair follows the nearest point', () => {
    const withScrub: Scene = {
      w: 200,
      h: 100,
      label: 'Scrub',
      marks: [],
      targets: [],
      scrub: {
        x: 0,
        y: 0,
        width: 200,
        height: 100,
        points: [
          { x: 10, tip: [{ text: 'first' }], marks: [{ kind: 'circle', cx: 10, cy: 10, r: 3, cls: 'dot-a' }] },
          { x: 150, tip: [{ text: 'second' }], marks: [{ kind: 'circle', cx: 150, cy: 10, r: 3, cls: 'dot-b' }] },
        ],
      },
    };
    render(
      <>
        <TooltipLayer />
        <SceneSvg name="party-map" scene={withScrub} />
      </>,
    );
    const svg = screen.getByRole('img');
    const hit = svg.querySelector('rect.hit')!;
    const spy = jest.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0 } as DOMRect);
    try {
      fireEvent.pointerMove(hit, { clientX: 140, clientY: 5 });
      expect(screen.getByRole('tooltip')).toHaveTextContent('second');
      expect(svg.querySelector('.dot-b')).not.toBeNull();
      expect(svg.querySelector('.dot-a')).toBeNull();
      fireEvent.pointerMove(hit, { clientX: 5, clientY: 5 });
      expect(screen.getByRole('tooltip')).toHaveTextContent('first');
      fireEvent.pointerLeave(hit);
      expect(screen.queryByRole('tooltip')).toBeNull();
      expect(svg.querySelector('.dot-a')).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
