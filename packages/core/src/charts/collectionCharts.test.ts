import { describe, expect, test } from '@jest/globals';
import { CHART_COLORS, COLORS } from '@congress/eslint-config/old-names';
import { DAY_MS, fmtDay, toT } from '../format';
import { calendarGrid, meetingCalendarTable, recordIssues } from './browse';
import { STATE_STEPS } from './fingerprint';
import { CHART_ON_SCALE_ROLES, CHART_ROLES, type LegendItem, type Mark, type Scene } from './scene';
import { MARGINS_LEGEND, marginsScene, marginsTable, RECORD_LEGEND, recordScene, recordTable, type MarginVote, type RecordIssueBar } from './viz';

// The four Browse collection charts together: nothing but the neutral roles, and each table
// has what the marks show. The nomination stages are a bar list and the committee calendar a
// component: their colours are tested in @congress/ui (collectionCharts.test.tsx), and the
// stages' table against their bars in ../browse/viz.test.tsx.

const flat = (marks: Mark[]): Mark[] => marks.flatMap((m) => (m.kind === 'g' ? flat(m.marks) : [m]));
const role = (color: string) => color.match(/^var\(--([\w-]+)\)$/)?.[1];
// 'transparent' and 'none' paint nothing
const allowed = (color: string) => color === 'transparent' || color === 'none' || CHART_ROLES.includes(role(color) ?? '');

/** Every colour a scene's marks, its legend and its tips' dots name. */
const colorsOf = (scene: Scene, legend: LegendItem[]) => [
  ...flat(scene.marks).flatMap((m) => [m.style?.fill, m.style?.stroke]),
  ...legend.map((l) => l.color),
  ...scene.targets.flatMap((t) => t.tip.flatMap((b) => ('table' in b ? b.table.map((r) => r[0]) : []))),
];
const outside = (scene: Scene, legend: LegendItem[]) => [...new Set(colorsOf(scene, legend).filter((c): c is string => !!c && !allowed(c)))];
/** The classes whose colours come from app/globals.css (tested in the web app). */
const classesOf = (scene: Scene) => [...new Set(flat(scene.marks).flatMap((m) => (m.cls ? [m.cls.trim()] : [])))].sort();

const T0 = toT('2026-01-05');
const votes: MarginVote[] = (
  [
    [1, 30, 'confirm', true],
    [20, -12, 'confirm', false],
    [40, 4, 'cloture', true],
    [60, -2, 'cloture', false],
    [80, 100, 'confirm', true],
  ] as const
).map(([d, margin, kind, passed]) => ({ t: T0 + d * DAY_MS, margin, kind, passed, tip: [] }));
const margins = () => marginsScene({ votes, start: T0, end: T0 + 100 * DAY_MS }, 600);

const issues: RecordIssueBar[] = recordIssues(
  [
    ['2026-01-05', 1, [1, 100], [101, 400]],
    ['2026-01-06', 2, [401, 450], [451, 460]],
    ['2026-01-07', 3, [461, 461], [462, 961]],
  ].map(([date, n, senate, house]) => {
    const [s, h] = [senate, house] as [number, number][];
    return {
      issue: {
        issueDate: date as string,
        volumeNumber: 172,
        issueNumber: n as number,
        fullIssue: {
          sections: [
            { name: 'Senate Section', startPage: `S${s![0]}`, endPage: `S${s![1]}` },
            { name: 'House Section', startPage: `H${h![0]}`, endPage: `H${h![1]}` },
          ],
        },
      },
    } as never;
  }),
).map((x) => x.bar);
const record = () => recordScene({ issues }, 600);

describe('collection charts use only the neutral roles', () => {
  test('the list holds no party, vote or old name', () => {
    for (const name of ['dem', 'rep', 'ind', 'yes', 'no', ...Object.keys({ ...COLORS, ...CHART_COLORS })]) expect(allowed(`var(--${name})`)).toBe(false);
    expect(allowed('#c03033')).toBe(false);
  });

  test.each([
    ['nomination margins', margins, MARGINS_LEGEND],
    ['record pages', record, RECORD_LEGEND],
  ])('%s: marks, legend and tips', (_, scene, legend) => {
    expect(flat(scene().marks).length).toBeGreaterThan(5);
    expect(outside(scene(), legend)).toEqual([]);
    expect(['', 'grid', 'grid base', 'hit', 'tick']).toEqual(expect.arrayContaining(classesOf(scene())));
  });

  test('the calendar’s steps: a scale step with its own text colour', () => {
    for (const [fill, text] of STATE_STEPS) {
      expect(CHART_ROLES).toContain(role(fill));
      expect(CHART_ON_SCALE_ROLES).toContain(role(text));
    }
  });
});

describe('each table has what its marks show', () => {
  test('nomination margins: one mark a row, its height, kind and outcome', () => {
    const scene = margins();
    const all = flat(scene.marks);
    const rows = marginsTable({ votes }).rows;
    // one tap target a vote, at the vote's place
    const dots = all.filter((m) => m.kind === 'circle' && m.target != null).sort((a, b) => a.target! - b.target!) as Extract<Mark, { kind: 'circle' }>[];
    expect(dots).toHaveLength(rows.length);
    expect(scene.targets).toHaveLength(rows.length);
    // the margin read back from the grid's labels
    const ticks = all.filter((m): m is Extract<Mark, { kind: 'text' }> => m.kind === 'text' && /^[+-]?\d+$/.test(m.text));
    const [a, b] = [ticks[0]!, ticks[ticks.length - 1]!];
    const value = (y: number) => Math.round(Number(a.text) + ((y - (a.y! - 4)) / (b.y! - a.y!)) * (Number(b.text) - Number(a.text)));
    const shown = dots.map((d) => {
      const fill = d.style?.fill;
      const failed = fill === 'transparent';
      return [value(d.cy), failed ? null : fill === 'var(--bg)' ? 'End debate' : 'Confirmation', failed ? 'Failed' : 'Passed'];
    });
    expect(shown.map(([m, , outcome]) => [m, outcome])).toEqual(rows.map((r) => [Number(r[2]), r[3]]));
    shown.forEach(([, kind], i) => kind && expect(kind).toBe(rows[i]![1]));
    // and a cross for each failure
    expect(all.filter((m) => m.kind === 'line' && m.x1 !== m.x2 && m.y1 !== m.y2)).toHaveLength(2 * rows.filter((r) => r[3] === 'Failed').length);
  });

  test('record pages: a column a row, Senate and House heights as the table’s pages', () => {
    const scene = record();
    const table = recordTable({ issues });
    const columns = scene.marks.filter((m): m is Extract<Mark, { kind: 'g' }> => m.kind === 'g' && m.marks.some((x) => x.target != null));
    expect(columns).toHaveLength(table.rows.length);
    const heights = columns.map((c) =>
      (['var(--text)', 'var(--mark)'] as const).map((fill) => {
        const bar = c.marks.find((m) => m.kind === 'rect' && m.style?.fill === fill) as Extract<Mark, { kind: 'rect' }> | undefined;
        return bar?.height ?? 0;
      }),
    );
    const pages = table.rows.map((r) => [Number(r[table.columns.indexOf('Senate')]), Number(r[table.columns.indexOf('House')])]);
    const perPage = heights[0]![0]! / pages[0]![0]!;
    heights.forEach((h, i) => h.forEach((v, k) => expect(v / perPage).toBeCloseTo(pages[i]![k]!, 0)));
  });

  test('committee calendar: a row for each square with a count', () => {
    const start = toT('2026-11-02');
    const strip = (name: string, counts: [number, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [start + d * DAY_MS, Array.from({ length: n }, () => ({}))])) });
    const cal = { start, weeks: 4, today: start, strips: [strip('House', [[0, 1], [9, 12], [60, 3]]), strip('Senate', [[2, 4]]), strip('Joint', [[15, 2]])] };
    const squares = calendarGrid(cal).blocks.flatMap((b) => b.days.filter((d) => d.list.length).map((d) => [b.name, fmtDay(d.t), d.list.length]));
    expect(squares).toHaveLength(4);
    expect(meetingCalendarTable(cal).rows).toEqual(squares);
  });
});
