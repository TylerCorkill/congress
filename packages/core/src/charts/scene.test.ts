import { describe, expect, test } from '@jest/globals';
import { DAY_MS } from '../format';
import { countTicks, fmtUTC, g, hintAction, line, pct, r1, rect, runsText, s, text, tipText, timeTicks, type Tip } from './scene';

const utc = (y: number, m: number, d = 1) => Date.UTC(y, m - 1, d);

describe('hintAction', () => {
  test.each([
    [[{ hint: 'Click to open the issue' }], 'Open the issue'],
    [[{ hint: 'Tap to jump' }], 'Jump'],
    [[{ hint: 'Show more' }], 'Show more'],
    [[{ text: 'no hint' }], 'Open'],
    [[], 'Open'],
  ] as [Tip, string][])('%j', (tip, out) => expect(hintAction(tip)).toBe(out));
});

describe('tipText / runsText', () => {
  test('one block per line, empty ones dropped', () => {
    const tip: Tip = [
      { head: [{ b: 'Roll 12' }, ' · Jan 3'] },
      { text: 'plain' },
      { text: ['a ', { b: 'b' }], muted: true },
      { list: ['x', ['y', { b: 'z' }]] },
      { table: [['var(--x)', 'Dems', 3], [null, 'Total', 5]] },
      { hint: 'Click to open' },
    ];
    expect(tipText(tip)).toBe('Roll 12 · Jan 3. plain. a b. x; yz. Dems 3; Total 5');
    expect(tipText([])).toBe('');
  });
  test('runsText', () => {
    expect(runsText('s')).toBe('s');
    expect(runsText(['a', { b: 'b' }])).toBe('ab');
  });
});

describe('formatting helpers', () => {
  test('r1, pct, s', () => {
    expect(r1(1.26)).toBe(1.3);
    expect(pct(0.456)).toBe('46%');
    expect(s(1, 'vote')).toBe('1 vote');
    expect(s(1200, 'vote')).toBe('1,200 votes');
    expect(s(0, 'vote')).toBe('0 votes');
  });
  test('fmtUTC uses UTC and merges options', () => {
    expect(fmtUTC(utc(2025, 1, 1), { month: 'short', day: 'numeric' })).toBe('Jan 1');
    expect(fmtUTC(utc(2025, 1, 1), { year: 'numeric' })).toBe('2025');
  });
});

describe('timeTicks', () => {
  test('daily ticks for a short span', () => {
    const t = timeTicks(utc(2025, 1, 1), utc(2025, 1, 4), 5);
    expect(t.map((k) => k.label)).toEqual(['Jan 1', 'Jan 2', 'Jan 3', 'Jan 4']);
  });
  test('first day boundary is rounded up', () => {
    const t = timeTicks(utc(2025, 1, 1) + 1000, utc(2025, 1, 3), 5);
    expect(t.map((k) => k.t)).toEqual([utc(2025, 1, 2), utc(2025, 1, 3)]);
  });
  test.each([
    [8, 5, 2],
    [30, 5, 7],
    [100, 8, 14],
  ])('%i-day span with at most %i ticks steps %i days', (days, max, step) => {
    const t0 = utc(2025, 1, 1);
    const t = timeTicks(t0, t0 + days * DAY_MS, max);
    expect(t[1].t - t[0].t).toBe(step * DAY_MS);
  });
  test('months, with the year on the first and every January', () => {
    const t = timeTicks(utc(2024, 11, 15), utc(2025, 3, 20), 5);
    expect(t.map((k) => k.label)).toEqual(['Dec 2024', 'Jan 2025', 'Feb', 'Mar']);
  });
  test('every other month skips odd indexes', () => {
    const t = timeTicks(utc(2025, 1, 1), utc(2025, 7, 1), 3);
    expect(t.map((k) => k.label)).toEqual(['Jan 2025', 'Mar', 'May', 'Jul']);
  });
  test('year labels from a 12-month step up', () => {
    const t = timeTicks(utc(2020, 1, 1), utc(2025, 1, 1), 3);
    expect(t.map((k) => k.label)).toEqual(['2020', '2022', '2024']);
  });
  test('too long a span: no ticks', () => {
    expect(timeTicks(utc(1900, 1, 1), utc(2025, 1, 1), 2)).toEqual([]);
  });
});

describe('countTicks', () => {
  test.each([
    [0, undefined, [0, 1]],
    [4, undefined, [0, 1, 2, 3, 4]],
    [10, undefined, [0, 5, 10]],
    [7, 2, [0, 5, 10]],
    [100, undefined, [0, 50, 100]],
    [1, 2, [0, 1]],
    [3, 2, [0, 2, 4]],
  ] as [number, number | undefined, number[]][])('max %i n %s', (max, n, out) => expect(countTicks(max, n)).toEqual(out));
});

describe('mark helpers', () => {
  test('line, text, rect, g', () => {
    expect(line(1, 2, 3, 4, 'grid', { opacity: 0.5 })).toEqual({ kind: 'line', x1: 1, x2: 2, y1: 3, y2: 4, cls: 'grid', style: { opacity: 0.5 } });
    expect(text(1, 2, 'hi', 'tick', 'end')).toEqual({ kind: 'text', x: 1, y: 2, text: 'hi', cls: 'tick', anchor: 'end', style: undefined });
    expect(rect(1, 2, 3, 4)).toEqual({ kind: 'rect', x: 1, y: 2, width: 3, height: 4 });
    expect(rect(1, 2, 3, 4, { rx: 2, target: 0 })).toMatchObject({ rx: 2, target: 0 });
    expect(g([line(0, 0, 0, 0)], { target: 3 })).toMatchObject({ kind: 'g', target: 3 });
    expect(g([])).toEqual({ kind: 'g', marks: [] });
  });
});
