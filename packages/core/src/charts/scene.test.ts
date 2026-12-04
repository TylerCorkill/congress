import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../format';
import { countTicks, fmtUTC, g, hintAction, line, pct, r1, rect, runsText, s, text, timeTicks, tipText, type Tip } from './scene';

const T = (d: string) => Date.parse(`${d}T00:00:00Z`);
const labels = (t0: number, t1: number, n: number) => timeTicks(t0, t1, n).map((k) => k.label);

describe('tips', () => {
  const tip: Tip = [
    { head: [{ b: 'Roll 12' }, ' · Jan 3'] },
    { text: 'On passage' },
    { text: [{ b: 'Bold' }, ' plain'], muted: true },
    { list: ['a', [{ b: 'b' }]] },
    { table: [['var(--c-D)', 'Democrats', 3], [null, 'Total', 5]] },
    { hint: 'Click to open the issue' },
  ];

  it('reads as plain text', () => {
    expect(tipText(tip)).toBe('Roll 12 · Jan 3. On passage. Bold plain. a; b. Democrats 3; Total 5');
    expect(runsText('x')).toBe('x');
  });

  it("labels the app's action from the hint", () => {
    expect(hintAction(tip)).toBe('Open the issue');
    expect(hintAction([{ hint: 'Tap to list them' }])).toBe('List them');
    expect(hintAction([{ hint: 'Show more' }])).toBe('Show more');
    expect(hintAction([{ text: 'x' }])).toBe('Open');
  });
});

describe('scales', () => {
  it('formats numbers', () => {
    expect([r1(1.26), r1(-0.04), pct(0.456), s(1, 'bill'), s(2000, 'bill')]).toEqual([1.3, -0, '46%', '1 bill', `${(2000).toLocaleString()} bills`]);
    expect(fmtUTC(T('2024-03-01'), { month: 'short' })).toBe('Mar');
  });

  it('ticks by days, weeks, months and years', () => {
    expect(labels(T('2024-03-01'), T('2024-03-04'), 6)).toEqual(['Mar 1', 'Mar 2', 'Mar 3', 'Mar 4']);
    expect(labels(T('2024-03-01'), T('2024-03-10'), 6)).toEqual(['Mar 1', 'Mar 3', 'Mar 5', 'Mar 7', 'Mar 9']);
    expect(labels(T('2024-03-01'), T('2024-04-10'), 6)).toEqual(['Mar 1', 'Mar 8', 'Mar 15', 'Mar 22', 'Mar 29', 'Apr 5']);
    expect(labels(T('2024-01-01'), T('2024-04-01'), 4)).toEqual(['Jan 2024', 'Feb', 'Mar', 'Apr']);
    // Mid-month start: the first tick is the next month, and carries the year.
    expect(labels(T('2023-11-15'), T('2024-02-15'), 4)).toEqual(['Dec 2023', 'Jan 2024', 'Feb']);
    expect(labels(T('2023-01-01'), T('2024-12-31'), 5)).toEqual(['Jan 2023', 'Jul', 'Jan 2024', 'Jul']);
    expect(labels(T('2015-01-01'), T('2024-12-31'), 6)).toEqual(['2016', '2018', '2020', '2022', '2024']);
    expect(labels(T('1800-01-01'), T('2024-12-31'), 2)).toEqual([]);
    // Day ticks start at the next midnight.
    expect(timeTicks(T('2024-03-01') + 1, T('2024-03-02'), 5).map((k) => k.t)).toEqual([T('2024-03-02')]);
    expect(timeTicks(T('2024-03-01'), T('2024-03-01') + DAY_MS / 2, 5)).toHaveLength(1);
  });

  it('counts by 1, 2 or 5 steps from zero', () => {
    expect(countTicks(0)).toEqual([0, 1]);
    expect(countTicks(3)).toEqual([0, 1, 2, 3]);
    expect(countTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(countTicks(120)).toEqual([0, 50, 100, 150]);
    expect(countTicks(10, 2)).toEqual([0, 5, 10]);
    expect(countTicks(1000)).toEqual([0, 500, 1000]);
  });
});

describe('mark helpers', () => {
  it('builds marks', () => {
    expect(line(1, 2, 3, 4)).toEqual({ kind: 'line', x1: 1, x2: 2, y1: 3, y2: 4, cls: undefined, style: undefined });
    expect(text(1, 2, 't', 'tick', 'end', { fill: 'x' })).toEqual({ kind: 'text', x: 1, y: 2, text: 't', cls: 'tick', anchor: 'end', style: { fill: 'x' } });
    expect(rect(1, 2, 3, 4)).toEqual({ kind: 'rect', x: 1, y: 2, width: 3, height: 4 });
    expect(rect(1, 2, 3, 4, { rx: 2, target: 0 })).toEqual({ kind: 'rect', x: 1, y: 2, width: 3, height: 4, rx: 2, target: 0 });
    expect(g([], { hidden: true })).toEqual({ kind: 'g', marks: [], hidden: true });
    expect(g([])).toEqual({ kind: 'g', marks: [] });
  });
});
