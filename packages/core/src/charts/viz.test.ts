import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../format';
import { sceneText } from '../testing/scene';
import {
  CALENDAR_SHADES, MARGINS_LEGEND, PARTY_MAP_LABEL, PARTY_MAP_LEGEND, QUADRANTS, RECORD_LEGEND, TREEMAP_LABEL, barRows, calendarScene, calendarTable,
  congressBarsScene, congressBarsTable, fitName, marginBarsScene, marginBarsTable, marginsScene, marginsTable, monthBarsScene, monthBarsTable,
  partyMapScene, partyMapTable, recordScene, recordTable, shareBar, squarify, treemapScene, treemapTable, type CalendarStrip, type MarginBar,
  type MarginVote, type PartyPoint, type RecordIssueBar, type Tile,
} from './viz';

const WIDTHS = [360, 720];
const tip = (s: string) => [{ text: s }];
const day = (d: string) => Date.parse(`${d}T00:00:00Z`);

describe('partyMapScene', () => {
  const points: PartyPoint[] = [
    { d: 0.9, r: 0.95, passed: true, tip: tip('consensus') },
    { d: 0.1, r: 0.9, passed: false, tip: tip('rep line') },
    { d: 0.95, r: 0.05, passed: true, tip: tip('dem line'), color: 'var(--c-house)' },
    { d: 0.5, r: 0.5, passed: true, tip: tip('tie, consensus') },
  ];

  it.each(WIDTHS)('draws quadrants and dots at %i px', (w) => {
    expect(sceneText(partyMapScene({ points }, w))).toMatchSnapshot();
  });

  it('draws failed votes last, picking by the original index', () => {
    const s = partyMapScene({ points, label: 'Custom' }, 600);
    expect(s.label).toBe('Custom');
    expect(s.targets.map((t) => t.pick)).toEqual([0, 2, 3, 1]);
    expect(partyMapScene({ points: [] }, 100)).toMatchObject({ label: PARTY_MAP_LABEL, targets: [] });
  });

  it('tables the quadrants', () => {
    expect(partyMapTable({ points }).rows).toEqual([['Consensus', 2], ['Republican party line', 1], ['Democratic party line', 1], ['Both against', 0]]);
    expect(QUADRANTS.map(([k]) => k)).toEqual(['consensus', 'rep', 'dem', 'against']);
    expect(PARTY_MAP_LEGEND).toHaveLength(2);
  });
});

describe('marginBarsScene', () => {
  const bars: MarginBar[] = [
    { t: day('2024-01-10'), margin: 120, color: 'var(--c-pass)', tip: tip('a') },
    { t: day('2024-01-11'), margin: 0, color: 'var(--c-pass)', tip: tip('tie') },
    { t: day('2024-02-01'), margin: -35, color: 'var(--c-fail)', tip: tip('b') },
    { t: day('2024-03-01'), margin: 5, color: 'var(--c-pass)', tip: tip('c') },
  ];

  it.each(WIDTHS)('draws bars above and below zero at %i px', (w) => {
    expect(sceneText(marginBarsScene({ bars }, w))).toMatchSnapshot();
  });

  it('handles no bars and tables margins', () => {
    expect(marginBarsScene({ bars: [], label: 'x' }, 300).targets).toEqual([]);
    expect(marginBarsTable({ bars }).rows.map((r) => r[1])).toEqual(['+120', '0', '-35', '+5']);
  });
});

describe('barRows and shareBar', () => {
  const rows = [
    { key: 'a', label: 'A', n: 1000, color: 'x' },
    { key: 'b', label: 'B', n: 1, color: 'y' },
    { key: 'c', label: 'C', n: 0, color: 'z' },
  ];
  it('fills each row against the largest, with a minimum sliver', () => {
    expect(barRows(rows).map((r) => r.fill)).toEqual([1, 0.006, 0]);
    expect(barRows(rows, 2000).map((r) => r.fill)).toEqual([0.5, 0.006, 0]);
    expect(barRows([])).toEqual([]);
  });
  it('shares the total', () => {
    expect(shareBar(rows).map((r) => r.share)).toEqual([1000 / 1001, 1 / 1001, 0]);
    expect(shareBar([{ key: 'z', label: 'Z', n: 0, color: '' }])[0].share).toBe(0);
  });
});

describe('marginsScene', () => {
  const votes: MarginVote[] = [
    { t: day('2024-01-10'), margin: 30, kind: 'confirm', passed: true, tip: tip('confirmed') },
    { t: day('2024-02-10'), margin: -12, kind: 'cloture', passed: false, tip: tip('cloture failed') },
    { t: day('2024-03-10'), margin: 95, kind: 'cloture', passed: true, tip: tip('cloture') },
  ];
  it.each(WIDTHS)('draws dots and rings by margin at %i px', (w) => {
    expect(sceneText(marginsScene({ votes, start: day('2024-01-01'), end: day('2024-04-01') }, w))).toMatchSnapshot();
  });
  it('handles a single day and no votes', () => {
    const s = marginsScene({ votes: [], start: day('2024-01-01'), end: day('2024-01-01') }, 300);
    expect(s.targets).toEqual([]);
    expect(s.marks.filter((m) => m.kind === 'g')).toHaveLength(8); // -10 to +60 by 10
  });
  it('tables votes', () => {
    expect(marginsTable({ votes }).rows.map((r) => r.slice(1))).toEqual([['Confirmation', '+30', 'Passed'], ['Cloture', '-12', 'Failed'], ['Cloture', '+95', 'Passed']]);
    expect(MARGINS_LEGEND[1].shape).toBe('ring');
  });
});

describe('calendarScene', () => {
  const start = day('2024-01-29'); // a Monday
  const strips: CalendarStrip<{ title?: string }>[] = [
    {
      name: 'House',
      days: new Map([
        [start, [{ title: 'Markup' }]],
        [start + DAY_MS, Array.from({ length: 7 }, (_, i) => ({ title: i ? `Hearing ${i}` : undefined }))],
        [start + 9 * DAY_MS, []],
      ]),
    },
    { name: 'Senate', days: new Map([[start + 15 * DAY_MS, [{ title: 'One' }, { title: 'Two' }, { title: 'Three' }]]]) },
  ];

  it('counts one meeting in the singular', () => {
    const s = calendarScene({ strips: [{ name: 'Joint', days: new Map([[start, [{ title: 'Only' }]]]) }], start, weeks: 1, today: 0 }, 300);
    expect(JSON.stringify(s.marks)).toContain('"1 meeting"');
  });

  it.each(WIDTHS)('draws a strip per chamber at %i px', (w) => {
    const s = calendarScene({ strips, start, weeks: 3, today: start + 2 * DAY_MS }, w);
    // 2 strips × 3 weeks × 7 days, one target each.
    expect(s.targets).toHaveLength(42);
    expect(sceneText({ ...s, targets: s.targets.filter((t) => t.pick) })).toMatchSnapshot();
  });

  it('picks days with meetings only, and lists at most five', () => {
    const s = calendarScene({ strips, start, weeks: 3, today: 0 }, 500);
    const picked = s.targets.filter((t) => t.pick);
    expect(picked.map((t) => [t.pick!.strip, t.pick!.list.length])).toEqual([['House', 1], ['House', 7], ['Senate', 3]]);
    expect(picked[1].tip).toContainEqual({ text: 'and 2 more', muted: true });
    expect(picked[1].tip).toContainEqual({ list: ['Untitled', 'Hearing 1', 'Hearing 2', 'Hearing 3', 'Hearing 4'] });
    expect(s.targets[2].tip[1]).toEqual({ text: 'No meetings' });
  });

  it('drops a partial first month name that would collide', () => {
    // Starts on Jan 29: February begins in the second column.
    const months = calendarScene({ strips, start, weeks: 3, today: 0 }, 500).marks.filter((m) => m.kind === 'text');
    expect(months.map((m) => (m.kind === 'text' ? m.text : ''))).toEqual(['Feb']);
    const long = calendarScene({ strips: [], start: day('2024-01-01'), weeks: 10, today: 0 }, 500).marks.filter((m) => m.kind === 'text');
    expect(long.map((m) => (m.kind === 'text' ? m.text : ''))).toEqual(['Jan', 'Feb', 'Mar']);
  });

  it('tables days with meetings, and has a shade key', () => {
    expect(calendarTable({ strips, start, weeks: 3, today: 0 }).rows.map((r) => [r[0], r[2]])).toEqual([['House', 1], ['House', 7], ['Senate', 3]]);
    expect(CALENDAR_SHADES.map((c) => c.opacity ?? 0)).toEqual([0, 0.25, 0.45, 0.7, 1]);
  });
});

describe('recordScene', () => {
  const issues: RecordIssueBar[] = [
    { label: '170-1', short: 'Jan 3', pages: { senate: 20, house: 30, ext: 5, digest: 0 }, tip: tip('one') },
    { label: '170-2', short: 'Jan 4', pages: { senate: 0, house: 0, ext: 0, digest: 0 }, tip: tip('empty') },
  ];
  it.each(WIDTHS)('stacks pages by section at %i px', (w) => {
    expect(sceneText(recordScene({ issues }, w))).toMatchSnapshot();
  });
  it('thins labels and tables pages', () => {
    const many = recordScene({ issues: Array.from({ length: 40 }, (_, i) => ({ ...issues[0], label: `L${i}` })) }, 300);
    expect(many.marks.flatMap((m) => (m.kind === 'g' ? m.marks : [])).filter((m) => m.kind === 'text' && m.text.startsWith('L')).length).toBeLessThan(40);
    expect(recordTable({ issues }).rows).toEqual([['170-1', 'Jan 3', 20, 30, 5, 0], ['170-2', 'Jan 4', 0, 0, 0, 0]]);
    expect(RECORD_LEGEND.map((l) => l.text)).toEqual(['Senate', 'House', 'Extensions of Remarks', 'Daily Digest']);
    expect(recordScene({ issues: [] }, 300).targets).toEqual([]);
  });
});

describe('treemap', () => {
  const tiles: Tile[] = [
    { key: 'health', name: 'Health', n: 60, tip: tip('Health'), split: { D: 30, R: 0, I: 10 } },
    { key: 'tax', name: 'Taxation and a very long policy area name', n: 30, tip: tip('Tax'), split: { D: 0, R: 0, I: 0 } },
    { key: 'arts', name: 'Arts', n: 9, tip: tip('Arts') },
    { key: 'tiny', name: 'Tiny', n: 1, tip: tip('Tiny'), split: { D: 1, R: 0, I: 0 } },
    { key: 'none', name: 'None', n: 0, tip: tip('None') },
  ];

  it('squarifies into the box, preserving area', () => {
    const placed = squarify(tiles.filter((t) => t.n), 0, 0, 400, 200);
    const area = placed.reduce((n, p) => n + p.w * p.h, 0);
    expect(area).toBeCloseTo(400 * 200);
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-9);
      expect(p.x + p.w).toBeLessThanOrEqual(400 + 1e-9);
      expect(p.y + p.h).toBeLessThanOrEqual(200 + 1e-9);
    }
    // A tall box lays rows across.
    expect(squarify(tiles.slice(0, 2), 0, 0, 100, 300)[0]).toMatchObject({ x: 0, y: 0, w: 100 });
    expect(squarify([], 0, 0, 10, 10)).toEqual([]);
  });

  it.each(WIDTHS)('draws tiles with party strips at %i px', (w) => {
    expect(sceneText(treemapScene({ tiles, selected: 'tax' }, w))).toMatchSnapshot();
  });

  it('picks tiles by key and fits names', () => {
    const s = treemapScene({ tiles, selected: null, height: 100, label: 'L' }, 300, 9);
    expect(s.targets.map((t) => t.pick)).toEqual(['health', 'tax', 'arts', 'tiny']);
    expect(s.h).toBe(100);
    expect(treemapScene({ tiles: [], selected: null }, 300)).toMatchObject({ label: TREEMAP_LABEL, marks: [] });
    expect(fitName('Health', 200)).toBe('Health');
    expect(fitName('International Affairs', 100)).toBe('Internation…');
    expect(fitName('International Affairs', 100, 14)).toBe('Inter…');
  });

  it('tables tiles, with party columns when any tile has a split', () => {
    expect(treemapTable({ tiles })).toEqual({
      caption: 'Bills by policy area',
      columns: ['Policy area', 'Bills', 'D', 'R', 'I'],
      rows: [['Health', 60, 30, 0, 10], ['Taxation and a very long policy area name', 30, 0, 0, 0], ['Arts', 9, '', '', ''], ['Tiny', 1, 1, 0, 0]],
      numeric: [false, true, true, true, true],
    });
    expect(treemapTable({ tiles: [tiles[2]] })).toEqual({ caption: 'Bills by policy area', columns: ['Policy area', 'Bills'], rows: [['Arts', 9]], numeric: [false, true] });
  });
});

describe('monthBarsScene', () => {
  const months = [
    { t: Date.UTC(2023, 0, 1), n: 3 },
    { t: Date.UTC(2023, 1, 1), n: 0 },
    { t: Date.UTC(2023, 2, 1), n: 1 },
  ];
  it.each(WIDTHS)('draws a bar per month at %i px', (w) => {
    expect(sceneText(monthBarsScene({ months }, w))).toMatchSnapshot();
  });
  it('handles no months and tables', () => {
    expect(monthBarsScene({ months: [] }, 200).marks).toEqual([]);
    expect(monthBarsTable({ months }).rows).toEqual([['Jan 2023', 3], ['Feb 2023', 0], ['Mar 2023', 1]]);
  });
});

describe('congressBarsScene', () => {
  const rows = [
    { congress: 116, n: 4 },
    { congress: 117, n: 0 },
    { congress: 118, n: 1 },
  ];
  it.each(WIDTHS)('draws a bar per Congress at %i px', (w) => {
    expect(sceneText(congressBarsScene({ rows, pickable: true }, w))).toMatchSnapshot();
  });
  it('labels only the ends when narrow, and picks only when pickable', () => {
    const narrow = congressBarsScene({ rows }, 60);
    expect(narrow.marks.filter((m) => m.kind === 'text').map((m) => (m.kind === 'text' ? m.text : ''))).toEqual(['116th', '118th']);
    expect(narrow.targets.every((t) => t.pick === undefined)).toBe(true);
    expect(congressBarsScene({ rows: rows.slice(0, 1) }, 20).marks.filter((m) => m.kind === 'text')).toHaveLength(1);
    expect(congressBarsScene({ rows: [] }, 20).marks).toEqual([]);
    expect(congressBarsScene({ rows, pickable: true }, 600).targets.map((t) => t.pick)).toEqual([116, undefined, 118]);
    expect(congressBarsTable({ rows }).rows).toEqual([['116th', 4], ['117th', 0], ['118th', 1]]);
  });
});
