import { describe, expect, test } from '@jest/globals';
import { DAY_MS } from '../format';
import type { Mark, Scene, Tip } from './scene';
import {
  barRows,
  congressBarsScene,
  congressBarsTable,
  marginBarsScene,
  marginBarsTable,
  MARGINS_LEGEND,
  marginsScene,
  marginsTable,
  monthBarsScene,
  monthBarsTable,
  partyMapScene,
  partyMapTable,
  QUADRANTS,
  recordScene,
  recordTable,
  RECORD_LEGEND,
  type BarRow,
  type RecordIssueBar,
} from './viz';

const T = (d: string) => Date.parse(d + 'T00:00:00Z');
const tip = (s: string): Tip => [{ text: s }];
const flat = (marks: Mark[]): Mark[] => marks.flatMap((m) => (m.kind === 'g' ? flat(m.marks) : [m]));
const texts = (marks: Mark[]) => flat(marks).flatMap((m) => (m.kind === 'text' ? [m.text] : []));

describe('party map', () => {
  const points = [
    { d: 0.9, r: 0.9, passed: true, tip: tip('a') },
    { d: 0.1, r: 0.9, passed: false, tip: tip('b') },
    { d: 0.9, r: 0.1, passed: true, tip: tip('c') },
    { d: 0.1, r: 0.1, passed: false, tip: tip('d') },
    { d: 0.2, r: 0.2, passed: false, tip: tip('e') },
  ];
  const dots = (sc: { marks: Mark[] }) => flat(sc.marks).flatMap((m) => (m.kind === 'circle' ? [m] : []));
  test('scene: failed drawn last, the caller’s shape, in the text colour', () => {
    const sc = partyMapScene({ points: [points[0]!, points[1]!, { ...points[2]!, shape: 'ring' }, points[3]!] }, 600);
    expect(sc.label).toBe('Each roll call by the share of Democrats and Republicans voting Yea');
    expect([sc.w, sc.h]).toEqual([600, 26 + 430]);
    expect(sc.targets.map((t) => t.pick)).toEqual([0, 2, 1, 3]);
    expect(dots(sc).map((d) => d.style)).toEqual([
      { fill: 'var(--text)', fillOpacity: 0.32, stroke: 'var(--text)', strokeOpacity: 0.7, strokeWidth: 1 },
      { fill: 'var(--text)', fillOpacity: 0, stroke: 'var(--text)', strokeWidth: 1.5 },
      { fill: 'var(--text)', fillOpacity: 0.32, stroke: 'var(--text)', strokeOpacity: 0.7, strokeWidth: 1 },
      { fill: 'var(--text)', fillOpacity: 0.32, stroke: 'var(--text)', strokeOpacity: 0.7, strokeWidth: 1 },
    ]);
    expect(dots(sc)[0]!.r).toBe(4.5);
  });
  test('Republicans run across and Democrats up, with grid lines every 25%', () => {
    const sc = partyMapScene({ points: [{ d: 1, r: 0, passed: true, tip: tip('d only') }] }, 600);
    expect(dots(sc)[0]).toMatchObject({ cx: 50, cy: 36 });
    const lines = flat(sc.marks).flatMap((m) => (m.kind === 'line' ? [m] : []));
    expect(lines.filter((l) => l.x1 === l.x2).map((l) => l.x1)).toEqual([50, 185, 320, 455, 590]);
    expect(lines.filter((l) => l.y1 === l.y2)).toHaveLength(5);
    expect(texts(sc.marks).filter((t) => t.endsWith('%'))).toHaveLength(10);
    const titles = flat(sc.marks).flatMap((m) => (m.kind === 'text' && m.cls === 'lbl' ? [[m.text, m.style?.fill]] : []));
    expect(titles).toEqual([['Democrats voting yes', 'var(--dem)'], ['Republicans voting yes', 'var(--rep)']]);
    expect(texts(sc.marks)).not.toContain('Consensus');
  });
  test('a shorter plot and smaller dots under 500px wide', () => {
    const sc = partyMapScene({ points, label: 'custom' }, 390);
    expect(sc).toMatchObject({ label: 'custom', h: 26 + 330 });
    expect(dots(sc)[0]!.r).toBe(3.6);
    expect(partyMapScene({ points: [] }, 0).targets).toEqual([]);
  });
  test('table counts per quadrant', () => {
    expect(partyMapTable({ points }).rows).toEqual([['Consensus', 1], ['Republican party line', 1], ['Democratic party line', 1], ['Both against', 2]]);
    expect(QUADRANTS).toHaveLength(4);
  });
});

describe('margin bars', () => {
  const bar = (d: string, margin: number) => ({ t: T(d), margin, chamber: 'House' as const, color: 'blue', tip: tip(String(margin)) });
  test('scene with positive, negative and tied bars', () => {
    const bars = [bar('2025-01-10', 50), bar('2025-01-11', -30), bar('2025-02-01', 0), bar('2025-03-05', 4)];
    const sc = marginBarsScene({ bars }, 600);
    expect(sc.targets.map((t) => t.pick)).toEqual([0, 1, 2, 3]);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['+60', '0', '-40', 'Jan', 'Feb', 'Mar']));
    expect(texts(sc.marks).some((t) => t.startsWith('-'))).toBe(true);
    const bodies = flat(sc.marks).filter((m) => m.kind === 'rect' && m.cls !== 'hit');
    expect(bodies).toHaveLength(4);
    // The tie is a 1px sliver.
    expect(bodies[2]).toMatchObject({ height: 1 });
  });
  test('only positive margins, empty, custom label, months thinned when crowded', () => {
    expect(marginBarsScene({ bars: [] }, 300)).toMatchObject({ targets: [], label: 'Each roll call by date; bar height is Yes minus No' });
    expect(marginBarsScene({ bars: [bar('2025-01-01', 3)], label: 'x' }, 300).label).toBe('x');
    const crowded = Array.from({ length: 120 }, (_, i) => bar(new Date(T('2025-01-01') + i * 3 * DAY_MS).toISOString().slice(0, 10), 5));
    const months = texts(marginBarsScene({ bars: crowded }, 400).marks).filter((t) => /^[A-Z][a-z]{2}$/.test(t));
    expect(months.length).toBeLessThan(13);
    // Months closer than a label apart are skipped, not every month after the first.
    expect(months.length).toBeGreaterThanOrEqual(4);
  });
  test('the margin labels keep room for their text at the phone app\'s largest chart size', () => {
    const labels = flat(marginBarsScene({ bars: [bar('2025-01-10', 320)] }, 300).marks).filter((m) => m.kind === 'text' && m.anchor === 'end');
    // "+400" at 13px × 1.35 is about 39px wide and ends at x.
    for (const m of labels) expect((m as { x: number }).x).toBeGreaterThanOrEqual(40);
  });
  test('table', () => {
    expect(marginBarsTable({ bars: [bar('2025-01-10', 5), bar('2025-01-11', -2), bar('2025-01-12', 0)] }).rows).toEqual([
      ['Jan 10, 2025', 'House', '+5'],
      ['Jan 11, 2025', 'House', '-2'],
      ['Jan 12, 2025', 'House', '0'],
    ]);
  });
});

describe('bar rows', () => {
  const rows: BarRow[] = [
    { key: 'a', label: 'A', n: 50, color: 'x' },
    { key: 'b', label: 'B', n: 1, color: 'y', note: 'n' },
    { key: 'c', label: 'C', n: 0, color: 'z' },
  ];
  test('barRows', () => {
    expect(barRows(rows).map((r) => r.fill)).toEqual([1, 0.02, 0]);
    expect(barRows(rows, 1000).map((r) => r.fill)).toEqual([0.05, 0.006, 0]);
    expect(barRows([])).toEqual([]);
    expect(barRows([{ key: 'a', label: 'A', n: 0, color: 'x' }])[0].fill).toBe(0);
  });
});

describe('senate margins', () => {
  const v = (d: string, margin: number, kind: 'confirm' | 'cloture', passed: boolean) => ({ t: T(d), margin, kind, passed, tip: tip(`${margin}`) });
  const circles = (sc: Scene) => flat(sc.marks).filter((m) => m.kind === 'circle');
  test('scene: a filled dot, a ring, and a cross over a gap drawn last; 20-step grid on a wide range', () => {
    const votes = [v('2025-01-10', 90, 'confirm', true), v('2025-02-10', -50, 'cloture', false), v('2025-03-10', 10, 'cloture', true)];
    const sc = marginsScene({ votes, start: T('2025-01-01'), end: T('2025-04-01') }, 600);
    expect(sc.targets.map((t) => t.pick)).toEqual([0, 1, 2]);
    const [filled, ring, gap, hit] = circles(sc);
    expect(filled.style).toEqual({ fill: 'var(--text)' });
    expect(ring.style).toEqual({ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 });
    expect(gap).toMatchObject({ r: 6.5, style: { fill: 'var(--bg)' } });
    expect(gap.target).toBeUndefined();
    expect(hit).toMatchObject({ r: 4.5, target: 1, style: { fill: 'transparent' } });
    // the cross is the last group, so nothing covers it
    const last = sc.marks.at(-1) as Extract<Mark, { kind: 'g' }>;
    expect(last.marks.map((m) => m.kind)).toEqual(['circle', 'line', 'line', 'circle']);
    expect(last.marks.filter((m) => m.kind === 'line').map((m) => m.style)).toEqual([{ stroke: 'var(--text)', strokeWidth: 2 }, { stroke: 'var(--text)', strokeWidth: 2 }]);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['+80', '0', '-40', 'Feb', 'More yes votes', 'More no votes']));
    expect(texts(sc.marks)).not.toContain('+70');
  });
  test('scene: default range uses a 10 step and keeps room for the words under zero; empty votes; zero-length range', () => {
    const sc = marginsScene({ votes: [v('2025-01-10', 20, 'confirm', true)], start: T('2025-01-10'), end: T('2025-01-10') }, 400);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['-10', '+10', '+60']));
    const zero = flat(sc.marks).find((m) => m.kind === 'line' && m.cls === 'grid base') as Extract<Mark, { kind: 'line' }>;
    const bottom = flat(sc.marks).filter((m) => m.kind === 'line').reduce((y, m) => Math.max(y, (m as Extract<Mark, { kind: 'line' }>).y1), 0);
    expect(bottom - zero.y1).toBeGreaterThanOrEqual(26);
    const tall = marginsScene({ votes: [v('2025-01-10', 100, 'confirm', true)], start: T('2025-01-01'), end: T('2025-02-01') }, 400);
    expect(texts(tall.marks)).toEqual(expect.arrayContaining(['-20', '+100']));
    expect(marginsScene({ votes: [], start: T('2025-01-01'), end: T('2025-02-01') }, 400).targets).toEqual([]);
  });
  test('the words on the zero line move to the end that has fewer marks', () => {
    const words = (votes: ReturnType<typeof v>[]) => flat(marginsScene({ votes, start: T('2025-01-01'), end: T('2025-12-31') }, 600).marks).find((m) => m.kind === 'text' && m.text === 'More no votes') as Extract<Mark, { kind: 'text' }>;
    expect(words([v('2025-10-10', 0, 'confirm', true)])).toMatchObject({ x: 46 });
    expect(words([v('2025-01-10', 0, 'confirm', true)])).toMatchObject({ x: 584, anchor: 'end' });
  });
  test('legend: the three marks, none told apart by colour', () => {
    expect(MARGINS_LEGEND.map((i) => [i.text, i.shape ?? 'dot', i.color])).toEqual([
      ['Confirmation vote', 'dot', 'var(--text)'],
      ['Vote to end debate (cloture)', 'ring', 'var(--text)'],
      ['Failed', 'cross', 'var(--text)'],
    ]);
  });
  test('table', () => {
    expect(marginsTable({ votes: [v('2025-01-10', 90, 'confirm', true), v('2025-02-10', -5, 'cloture', false)] }).rows).toEqual([
      ['Jan 10, 2025', 'Confirmation', '+90', 'Passed'],
      ['Feb 10, 2025', 'End debate', '-5', 'Failed'],
    ]);
  });
});

describe('record', () => {
  const issue = (label: string, pages: Partial<RecordIssueBar['pages']>): RecordIssueBar => ({
    label,
    short: 'Jan 1',
    date: '2025-01-01',
    pages: { senate: 0, house: 0, ext: 0, digest: 0, ...pages },
    tip: tip(label),
  });
  type Box = Extract<Mark, { kind: 'rect' }>;
  const boxes = (sc: Scene) => flat(sc.marks).filter((m): m is Box => m.kind === 'rect' && m.cls !== 'hit');
  const hits = (sc: Scene) => flat(sc.marks).filter((m): m is Box => m.kind === 'rect' && m.cls === 'hit');
  const on = (date: string, short: string, pages: Partial<RecordIssueBar['pages']>) => ({ ...issue('A', pages), date, short });

  test('the Senate on the baseline, the House 2 above it, each as tall as its own pages', () => {
    const sc = recordScene({ issues: [issue('A', { senate: 10, house: 30, ext: 500, digest: 500 })] }, 600);
    const [senate, house] = boxes(sc);
    expect(boxes(sc)).toHaveLength(2);
    expect(senate.style).toEqual({ fill: 'var(--text)' });
    expect(house.style).toEqual({ fill: 'var(--mark)' });
    expect(senate.rx).toBeUndefined();
    expect(senate.y + senate.height).toBeCloseTo(190);
    expect(house.y + house.height).toBeCloseTo(senate.y - 2);
    // 40 pages is the top tick: the two heights share the 180 as 10 and 30
    expect([senate.height, house.height]).toEqual([45, 135]);
  });
  test('only one chamber, or neither: no gap, and a full-height hit area for every issue', () => {
    const issues = [issue('A', { house: 20 }), issue('B', { senate: 20 }), issue('C', { ext: 4 }), { ...issue('D', {}), pages: {} as RecordIssueBar['pages'] }];
    const sc = recordScene({ issues }, 600);
    expect(boxes(sc).map((m) => m.y + m.height)).toEqual([190, 190]);
    expect(hits(sc).map((m) => [m.y, m.height])).toEqual(Array(4).fill([10, 180]));
    expect(sc.targets.map((t) => t.pick)).toEqual([0, 1, 2, 3]);
    expect(recordScene({ issues: [] }, 300).targets).toEqual([]);
  });
  test('a strong baseline, gridlines with page counts, and the label', () => {
    const sc = recordScene({ issues: [issue('A', { senate: 40 })] }, 600);
    const lines = flat(sc.marks).filter((m) => m.kind === 'line');
    expect(lines.at(-1)).toMatchObject({ y1: 190, style: { stroke: 'var(--border-strong)', strokeWidth: 2 } });
    expect(lines.slice(0, -1).map((m) => m.cls)).toEqual(Array(lines.length - 1).fill('grid'));
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['0', '40']));
    expect(sc.label).toBe('Senate and House pages printed in each issue of the Daily Record');
  });
  test('the first and last dates, with years only when they differ', () => {
    const dates = (issues: RecordIssueBar[]) => texts(recordScene({ issues }, 400).marks).filter((t) => /[A-Z][a-z]{2} /.test(t));
    expect(dates([on('2025-01-03', 'Jan 3', {}), on('2025-02-04', 'Feb 4', {}), on('2025-03-05', 'Mar 5', {})])).toEqual(['Jan 3', 'Mar 5']);
    expect(dates([on('2025-12-30', 'Dec 30', {}), on('2026-01-02', 'Jan 2', {})])).toEqual(['Dec 30, 2025', 'Jan 2, 2026']);
    expect(dates([on('2025-01-03', 'Jan 3', {})])).toEqual(['Jan 3']);
  });
  test('the column gap is 6, shrinking to 1 where 50 issues share a phone', () => {
    const fifty = Array.from({ length: 50 }, (_, i) => issue(`I${i}`, { house: i + 1 }));
    const narrow = recordScene({ issues: fifty }, 288);
    const [a, b] = boxes(narrow);
    expect(b.x - (a.x + a.width)).toBeCloseTo(1.2, 0);
    expect(a.width).toBeGreaterThan(3);
    const [c, d] = boxes(recordScene({ issues: fifty.slice(0, 10) }, 448));
    expect(d.x - (c.x + c.width)).toBeCloseTo(6, 0);
  });
  test('table and legend', () => {
    const t = recordTable({ issues: [issue('A', { senate: 2, ext: 1 }), { ...issue('B', {}), pages: {} as RecordIssueBar['pages'] }] });
    expect(t.columns).toEqual(['Issue', 'Date', 'Senate', 'House', 'Extensions of Remarks', 'Daily Digest']);
    expect(t.rows).toEqual([['A', 'Jan 1', 2, 0, 1, 0], ['B', 'Jan 1', 0, 0, 0, 0]]);
    expect(RECORD_LEGEND).toEqual([
      { color: 'var(--text)', text: 'Senate', shape: 'square' },
      { color: 'var(--mark)', text: 'House', shape: 'square' },
    ]);
  });
});

describe('month bars', () => {
  test('scene, singular, empty', () => {
    const months = [{ t: T('2025-01-01'), n: 1 }, { t: T('2025-02-01'), n: 4 }, { t: T('2025-03-01'), n: 0 }];
    const sc = monthBarsScene({ months }, 300);
    expect(sc.targets.map((t) => t.tip[1])).toEqual([{ text: '1 bill introduced' }, { text: '4 bills introduced' }, { text: '0 bills introduced' }]);
    expect(sc.targets[0].tip[0]).toEqual({ head: [{ b: 'January 2025' }] });
    expect(texts(sc.marks)).toEqual(['Jan 2025', 'Mar 2025']);
    expect(monthBarsScene({ months: [] }, 300)).toMatchObject({ marks: [], targets: [], h: 72 });
    expect(monthBarsTable({ months }).rows).toEqual([['Jan 2025', 1], ['Feb 2025', 4], ['Mar 2025', 0]]);
    expect(new Set(flat(sc.marks).flatMap((m) => (m.kind === 'rect' && m.cls !== 'hit' ? [m.style?.fill] : [])))).toEqual(new Set(['var(--mark)']));
  });
});

describe('congress bars', () => {
  const rows = [{ congress: 117, n: 3 }, { congress: 118, n: 0 }, { congress: 119, n: 1 }];
  test('wide bars label every Congress; pickable adds picks for non-empty bars', () => {
    const sc = congressBarsScene({ rows, pickable: true }, 300);
    expect(texts(sc.marks)).toEqual(['117th', '118th', '119th']);
    expect(sc.targets.map((t) => t.pick)).toEqual([117, undefined, 119]);
    expect(sc.targets[0].tip).toEqual([{ head: [{ b: '117th Congress' }] }, { text: '3 bills introduced' }, { hint: 'Click to show this Congress' }]);
    expect(sc.targets[2].tip[1]).toEqual({ text: '1 bill introduced' });
    expect(new Set(flat(sc.marks).flatMap((m) => (m.kind === 'rect' && m.cls !== 'hit' ? [m.style?.fill] : [])))).toEqual(new Set(['var(--mark)']));
  });
  test('narrow bars label only the ends; not pickable by default', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ congress: 100 + i, n: i }));
    const sc = congressBarsScene({ rows: many }, 200);
    expect(texts(sc.marks)).toEqual(['100th', '119th']);
    expect(sc.targets.every((t) => t.pick === undefined)).toBe(true);
    expect(texts(congressBarsScene({ rows: [{ congress: 101, n: 1 }] }, 20).marks)).toEqual(['101st']);
    expect(congressBarsScene({ rows: [] }, 100)).toMatchObject({ marks: [], h: 72 });
  });
  test('table', () => {
    expect(congressBarsTable({ rows }).rows).toEqual([['117th', 3], ['118th', 0], ['119th', 1]]);
  });
});
