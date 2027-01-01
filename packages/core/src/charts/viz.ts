import { DAY_MS, fmtDay, ordinal } from '../format';
import { countTicks, fmtUTC, g, line, pct, r1, rect, text, timeTicks, type Color, type DataTable, type LegendItem, type Mark, type MarkStyle, type Scene, type Target, type Tip } from './scene';

// The Browse, Votes and member/fingerprint charts as scenes (see ./scene.ts):
//   partyMapScene:    roll calls by share of each party voting Yea
//   marginBarsScene:  roll calls in date order, bar height = Yes minus No
//   barRows:          labelled horizontal bars (nomination pipeline, bill stages): plain layout data
//   marginsScene:     Senate nomination votes by date and margin
//   recordScene:      Congressional Record pages per issue, stacked by section
//   monthBarsScene:   a small count-per-month bar strip
//   congressBarsScene: the same per Congress
// Each has a *Table for the data-table fallback.

// ---------- party-line map ----------

// The caller gives a point's colour (default: the text colour) and shape: a see-through
// 'dot' (default), an open 'ring', or a 'solid' dot with the surface around it.
export type PartyPoint = { d: number; r: number; passed: boolean; tip: Tip; color?: Color; shape?: 'dot' | 'ring' | 'solid' };
export const QUADRANTS: [string, string, (p: { d: number; r: number }) => boolean][] = [
  ['consensus', 'Consensus', (p) => p.d >= 0.5 && p.r >= 0.5],
  ['rep', 'Republican party line', (p) => p.d < 0.5 && p.r >= 0.5],
  ['dem', 'Democratic party line', (p) => p.d >= 0.5 && p.r < 0.5],
  ['against', 'Both against', (p) => p.d < 0.5 && p.r < 0.5],
];
export const PARTY_MAP_LABEL = 'Each roll call by the share of Democrats and Republicans voting Yea';
export const PARTY_MAP_LEGEND: LegendItem[] = [
  { color: 'var(--c-pass)', text: 'Passed or agreed to' },
  { color: 'var(--c-fail)', text: 'Failed' },
];

const DOT_STYLE = {
  dot: (c: Color): MarkStyle => ({ fill: c, fillOpacity: 0.32, stroke: c, strokeOpacity: 0.7, strokeWidth: 1 }),
  // The unpainted fill still takes the pointer.
  ring: (c: Color): MarkStyle => ({ fill: c, fillOpacity: 0, stroke: c, strokeWidth: 1.5 }),
  solid: (c: Color): MarkStyle => ({ fill: c, fillOpacity: 0.7 }),
};

export function partyMapScene({ points, label = PARTY_MAP_LABEL }: { points: PartyPoint[]; label?: string }, w: number): Scene {
  // Failed votes last so the rarer color stays visible.
  const order = points.map((_, i) => i).sort((a, b) => Number(points[a].passed === false) - Number(points[b].passed === false));
  const narrow = w < 500;
  const CAPTION = 26; // the Democrats' axis title, above the plot
  const L = 50;
  const R = 10;
  const T = CAPTION + 10;
  const B = 46;
  const H = CAPTION + (narrow ? 330 : 430);
  const bottom = H - B;
  // Republicans across, Democrats up.
  const x = (f: number) => r1(L + f * Math.max(0, w - L - R));
  const y = (f: number) => r1(T + (1 - f) * (bottom - T));
  const marks: Mark[] = [
    text(0, 16, 'Democrats voting yes', 'lbl', undefined, { fill: 'var(--c-D)' }),
    ...[0, 0.25, 0.5, 0.75, 1].map((f) =>
      g([
        line(x(0), x(1), y(f), y(f), 'grid'),
        line(x(f), x(f), y(0), y(1), 'grid'),
        text(L - 8, y(f) + 4, pct(f), 'tick', 'end'),
        text(x(f), bottom + 21, pct(f), 'tick', f === 1 ? 'end' : 'middle'),
      ]),
    ),
    text(x(0.5), H - 6, 'Republicans voting yes', 'lbl', 'middle', { fill: 'var(--c-R)' }),
  ];
  const targets: Target[] = [];
  for (const i of order) {
    const p = points[i];
    const t = targets.push({ tip: p.tip, pick: i }) - 1;
    marks.push({ kind: 'circle', cls: 'dot', r: narrow ? 3.6 : 4.5, cx: x(p.r), cy: y(p.d), target: t, style: DOT_STYLE[p.shape ?? 'dot'](p.color || 'var(--text)') });
  }
  return { w, h: H, label, marks, targets };
}

export function partyMapTable({ points }: { points: PartyPoint[] }): DataTable {
  return {
    caption: 'Roll calls by the share of each party voting Yea, by quadrant',
    columns: ['Quadrant', 'Votes'],
    rows: QUADRANTS.map(([, name, pred]) => [name, points.filter(pred).length]),
    numeric: [false, true],
  };
}

// ---------- roll-call margins ----------

// One bar per roll call in date order; height is Yes minus No (failed votes can dip below
// zero). Bars sit side by side by index, so same-day votes don't overlap; month names
// mark where each month starts.
export type MarginBar = { t: number; margin: number; chamber: 'House' | 'Senate'; color: Color; tip: Tip };
export const MARGIN_BARS_LABEL = 'Each roll call by date; bar height is Yes minus No';

export function marginBarsScene({ bars, label = MARGIN_BARS_LABEL }: { bars: MarginBar[]; label?: string }, w: number): Scene {
  const L = 48; // room for "+400" in the phone app's largest chart text
  const R = 8;
  const T = 8;
  const PH = 200;
  const B = 22;
  const H = T + PH + B;
  const hi = Math.max(10, ...bars.map((b) => b.margin));
  const lo = Math.min(0, ...bars.map((b) => b.margin));
  const ticks = countTicks(hi);
  const max = ticks[ticks.length - 1];
  const bottom = lo < 0 ? -countTicks(-lo, 2).slice(-1)[0] : 0;
  const y = (m: number) => r1(T + ((max - m) / (max - bottom)) * PH);
  const band = (w - L - R) / Math.max(1, bars.length);
  const bw = Math.max(1, Math.min(10, band * 0.75));
  const grid = [...(bottom < 0 ? [bottom] : []), ...ticks];
  // Month labels where the month changes, thinned to fit.
  const months: { i: number; t: number }[] = [];
  bars.forEach((b, i) => {
    const prev = bars[i - 1];
    if (!prev || new Date(b.t).getUTCMonth() !== new Date(prev.t).getUTCMonth()) months.push({ i, t: b.t });
  });
  const minGap = 56 / band;
  // Each kept label is far enough from the one kept before it.
  const shown = months.reduce<typeof months>((kept, m) => (!kept.length || m.i - kept[kept.length - 1]!.i >= minGap ? [...kept, m] : kept), []);
  const targets: Target[] = [];
  const marks: Mark[] = [
    ...grid.map((m) => g([line(L, w - R, y(m), y(m), `grid ${m === 0 ? 'base' : ''}`), text(L - 8, y(m) + 4, `${m > 0 ? '+' : ''}${m}`, 'tick', 'end')])),
    ...shown.map((m) => text(r1(L + band * m.i), T + PH + 16, fmtUTC(m.t, { month: 'short' }), 'tick')),
    ...bars.map((b, i) => {
      const cx = L + band * (i + 0.5);
      // A tie still gets a 1px sliver above the baseline.
      const h = Math.max(1, Math.abs(y(b.margin) - y(0)));
      const top = b.margin >= 0 ? y(0) - h : y(0);
      const t = targets.push({ tip: b.tip, pick: i }) - 1;
      return g([rect(r1(cx - bw / 2), r1(top), r1(bw), r1(h), { style: { fill: b.color } }), rect(r1(L + band * i), T, r1(Math.max(band, 1)), PH, { cls: 'hit', target: t })]);
    }),
  ];
  return { w, h: H, label, marks, targets };
}

export function marginBarsTable({ bars }: { bars: MarginBar[] }): DataTable {
  return {
    caption: 'Roll calls by date with the margin (Yes minus No)',
    columns: ['Date', 'Chamber', 'Margin'],
    rows: bars.map((b) => [fmtDay(b.t), b.chamber, `${b.margin > 0 ? '+' : ''}${b.margin}`]),
    numeric: [false, false, true],
  };
}

// ---------- labelled bars ----------

export type BarRow = { key: string; label: string; n: number; color: Color; note?: string };

/** BarRows' layout: each row's fill as a fraction of the track (0 when n is 0, else at least 0.6%). */
export function barRows(rows: BarRow[], max?: number) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.n));
  return rows.map((r) => ({ ...r, fill: r.n ? Math.max(0.006, r.n / top) : 0 }));
}
// ---------- Senate vote margins ----------

export type MarginVote = { t: number; margin: number; kind: 'confirm' | 'cloture'; passed: boolean; tip: Tip };
// No colour tells the marks apart: filled is a confirmation, a ring a vote to end debate,
// and a cross a vote of either kind that failed.
export const MARGINS_LEGEND: LegendItem[] = [
  { color: 'var(--text)', text: 'Confirmation vote' },
  { color: 'var(--text)', text: 'Vote to end debate (cloture)', shape: 'ring' },
  { color: 'var(--text)', text: 'Failed', shape: 'cross' },
];

/** A dot's radius, and the reach of a cross's arms and of the gap around it. */
const DOT = 4.5;
const ARM = 3.5;
const GAP = 6.5;
/** About the width of "More yes votes". */
const WORDS = 100;

export function marginsScene({ votes, start, end }: { votes: MarginVote[]; start: number; end: number }, w: number): Scene {
  const L = 42;
  const R = 12;
  const T = 10;
  const PH = 220;
  const B = 24;
  const H = T + PH + B;
  const hi = Math.max(60, Math.ceil(Math.max(...votes.map((v) => v.margin), 0) / 10) * 10);
  let lo = Math.min(-10, Math.floor(Math.min(...votes.map((v) => v.margin), 0) / 10) * 10);
  // room under the zero line for its words, at the phone's largest chart text
  while ((-lo / (hi - lo)) * PH < 26) lo -= 10;
  const x = (t: number) => r1(L + ((t - start) / Math.max(DAY_MS, end - start)) * (w - L - R));
  const y = (m: number) => r1(T + (1 - (m - lo) / (hi - lo)) * PH);
  const step = hi - lo > 80 ? 20 : 10;
  const grid = [];
  for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) grid.push(m);
  const targets: Target[] = [];
  const dots: Mark[] = [];
  const crosses: Mark[] = [];
  votes.forEach((v, i) => {
    const target = targets.push({ tip: v.tip, pick: i }) - 1;
    const cx = x(v.t);
    const cy = y(v.margin);
    const at = { kind: 'circle', r: DOT, cx, cy, target } as const;
    if (v.passed) {
      dots.push({ ...at, style: v.kind === 'cloture' ? { fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 } : { fill: 'var(--text)' } });
    } else {
      const arm = (dx: number) => line(r1(cx - dx), r1(cx + dx), r1(cy - ARM), r1(cy + ARM));
      crosses.push(
        g([
          { kind: 'circle', r: GAP, cx, cy, style: { fill: 'var(--bg)' } },
          ...[arm(ARM), arm(-ARM)].map((m): Mark => ({ ...m, style: { stroke: 'var(--text)', strokeWidth: 2 } })),
          // the tap target: a dot's size, unseen
          { ...at, style: { fill: 'transparent' } },
        ]),
      );
    }
  });
  // the zero line's words go to the end with fewer marks in their way
  const inTheWay = (from: number) => votes.filter((v) => x(v.t) > from - DOT && x(v.t) < from + WORDS + DOT && Math.abs(y(v.margin) - y(0)) < 26).length;
  const atEnd = inTheWay(w - R - WORDS) < inTheWay(L);
  const words = (dy: number, s: string) => text(atEnd ? w - R - 4 : L + 4, y(0) + dy, s, 'tick', atEnd ? 'end' : undefined);
  const marks: Mark[] = [
    ...grid.map((m) => g([line(L, w - R, y(m), y(m), `grid ${m === 0 ? 'base' : ''}`), text(L - 8, y(m) + 4, `${m > 0 ? '+' : ''}${m}`, 'tick', 'end')])),
    ...timeTicks(start, end, Math.max(2, Math.floor((w - L) / 80))).map((tk) => text(x(tk.t), T + PH + 16, tk.label, 'tick', 'middle')),
    words(-6, 'More yes votes'),
    words(18, 'More no votes'),
    ...dots,
    // drawn last, so a failed vote shows in a crowd
    ...crosses,
  ];
  return { w, h: H, label: 'Senate nomination votes by date and margin', marks, targets };
}

export function marginsTable({ votes }: { votes: MarginVote[] }): DataTable {
  return {
    caption: 'Senate nomination votes by date and margin',
    columns: ['Date', 'Vote', 'Margin', 'Outcome'],
    rows: votes.map((v) => [fmtDay(v.t), v.kind === 'cloture' ? 'End debate' : 'Confirmation', `${v.margin > 0 ? '+' : ''}${v.margin}`, v.passed ? 'Passed' : 'Failed']),
  };
}

// ---------- committee calendar (drawn by MeetingCalendar in @congress/ui) ----------

export type CalendarMeeting = { title?: string };
export type CalendarStrip<M extends CalendarMeeting> = { name: string; days: Map<number, M[]> };
export type CalendarPick<M> = { t: number; list: M[]; strip: string };
export type CalendarProps<M extends CalendarMeeting> = { strips: CalendarStrip<M>[]; start: number; weeks: number; today: number };

// ---------- Congressional Record pages ----------

export const RECORD_SECTIONS = [
  ['senate', 'Senate', 'var(--text)'],
  ['house', 'House', 'var(--mark)'],
  ['ext', 'Extensions of Remarks', 'var(--scale-3)'],
  ['digest', 'Daily Digest', 'var(--scale-2)'],
] as const;
// The chart draws the two chambers; the other sections are in each issue's tip and in the table.
export const RECORD_LEGEND: LegendItem[] = RECORD_SECTIONS.slice(0, 2).map(([, n, c]) => ({ color: c, text: n, shape: 'square' }));
export type RecordPages = Record<(typeof RECORD_SECTIONS)[number][0], number>;
export type RecordIssueBar = { label: string; short: string; date: string; pages: RecordPages; tip: Tip };

const RECORD_LABEL = 'Senate and House pages printed in each issue of the Daily Record';

export function recordScene({ issues }: { issues: RecordIssueBar[] }, w: number): Scene {
  const L = 40;
  const R = 8;
  const T = 10;
  const PH = 180;
  const B = 22;
  const H = T + PH + B;
  const ticks = countTicks(Math.max(10, ...issues.map((d) => (d.pages.senate || 0) + (d.pages.house || 0))));
  const top = ticks[ticks.length - 1];
  const y = (v: number) => r1(T + PH - (v / top) * PH);
  const band = (w - L - R) / Math.max(1, issues.length);
  // 6 between columns, down to 1 where they are narrow
  const bw = Math.min(48, band - Math.max(1, Math.min(6, band / 4)));
  const targets: Target[] = [];
  const columns = issues.map((d, i) => {
    const x = r1(L + band * (i + 0.5) - bw / 2);
    const senate = d.pages.senate || 0;
    const house = d.pages.house || 0;
    const inner: Mark[] = [];
    if (senate) inner.push(rect(x, y(senate), r1(bw), r1(y(0) - y(senate)), { style: { fill: RECORD_SECTIONS[0][2] } }));
    // lifted 2 above the Senate's, so its height is still its own pages
    if (house) inner.push(rect(x, r1(y(senate + house) - (senate ? 2 : 0)), r1(bw), r1(y(senate) - y(senate + house)), { style: { fill: RECORD_SECTIONS[1][2] } }));
    inner.push(rect(r1(L + band * i), T, r1(band), PH, { cls: 'hit', target: targets.push({ tip: d.tip, pick: i }) - 1 }));
    return g(inner);
  });
  const first = issues[0];
  const last = issues[issues.length - 1];
  const years = !!first && first.date.slice(0, 4) !== last.date.slice(0, 4);
  const day = (d: RecordIssueBar) => (years ? `${d.short}, ${d.date.slice(0, 4)}` : d.short);
  const marks: Mark[] = [
    ...ticks.filter((v) => v).map((v) => g([line(L, w - R, y(v), y(v), 'grid'), text(L - 8, y(v) + 4, String(v), 'tick', 'end')])),
    g([{ ...line(L, w - R, y(0), y(0)), style: { stroke: 'var(--border-strong)', strokeWidth: 2 } }, text(L - 8, y(0) + 4, '0', 'tick', 'end')]),
    ...columns,
    ...(first ? [text(L, H - 4, day(first), 'tick')] : []),
    ...(issues.length > 1 ? [text(w - R, H - 4, day(last), 'tick', 'end')] : []),
  ];
  return { w, h: H, label: RECORD_LABEL, marks, targets };
}

export function recordTable({ issues }: { issues: RecordIssueBar[] }): DataTable {
  return {
    caption: RECORD_LABEL,
    columns: ['Issue', 'Date', ...RECORD_SECTIONS.map(([, n]) => n)],
    rows: issues.map((d) => [d.label, d.short, ...RECORD_SECTIONS.map(([k]) => d.pages[k] || 0)]),
    numeric: [false, false, ...RECORD_SECTIONS.map(() => true)],
  };
}

// ---------- monthly counts ----------

export type MonthCount = { t: number; n: number };
const fmtMonth = (t: number) => fmtUTC(t, { month: 'short', year: 'numeric' });

export function monthBarsScene({ months }: { months: MonthCount[] }, w: number): Scene {
  const T = 4;
  const PH = 52;
  const B = 16;
  const H = T + PH + B;
  const max = Math.max(1, ...months.map((m) => m.n));
  const band = w / Math.max(1, months.length);
  const targets: Target[] = [];
  const marks: Mark[] = months.map((m, i) => {
    const h = (m.n / max) * PH;
    const tip: Tip = [{ head: [{ b: fmtUTC(m.t, { month: 'long', year: 'numeric' }) }] }, { text: `${m.n} bill${m.n === 1 ? '' : 's'} introduced` }];
    return g([
      rect(r1(band * i + 1), r1(T + PH - h), r1(Math.max(1, band - 2)), r1(h), { rx: 1.5, style: { fill: 'var(--mark)' } }),
      rect(r1(band * i), T, r1(band), PH, { cls: 'hit', target: targets.push({ tip }) - 1 }),
    ]);
  });
  if (months.length) marks.push(text(0, H - 3, fmtMonth(months[0].t), 'tick'), text(w, H - 3, fmtMonth(months[months.length - 1].t), 'tick', 'end'));
  return { w, h: H, label: 'Bills introduced per month', marks, targets };
}

export const monthBarsTable = ({ months }: { months: MonthCount[] }): DataTable => ({
  caption: 'Bills introduced per month',
  columns: ['Month', 'Bills'],
  rows: months.map((m) => [fmtMonth(m.t), m.n]),
  numeric: [false, true],
});

// ---------- counts per Congress ----------

// One bar per Congress, oldest to newest (MonthBars' sibling for a whole career). Every
// Congress gets its label when the bars are wide enough, otherwise only the first and last.
export type CongressCount = { congress: number; n: number };

/** pickable: whether choosing a bar does something (the chart has onPick). */
export function congressBarsScene({ rows, pickable = false }: { rows: CongressCount[]; pickable?: boolean }, w: number): Scene {
  const T = 4;
  const PH = 52;
  const B = 16;
  const H = T + PH + B;
  const max = Math.max(1, ...rows.map((r) => r.n));
  const band = w / Math.max(1, rows.length);
  const every = band >= 34;
  const targets: Target[] = [];
  const marks: Mark[] = rows.map((r, i) => {
    const h = (r.n / max) * PH;
    const tip: Tip = [{ head: [{ b: `${ordinal(r.congress)} Congress` }] }, { text: `${r.n} bill${r.n === 1 ? '' : 's'} introduced` }];
    if (pickable && r.n > 0) tip.push({ hint: 'Click to show this Congress' });
    const inner = [
      rect(r1(band * i + 1), r1(T + PH - h), r1(Math.max(1, band - 2)), r1(h), { rx: 1.5, style: { fill: 'var(--mark)' } }),
      rect(r1(band * i), T, r1(band), PH, { cls: 'hit', target: targets.push(pickable && r.n > 0 ? { tip, pick: r.congress } : { tip }) - 1 }),
    ];
    if (every) inner.push(text(r1(band * i + band / 2), H - 3, ordinal(r.congress), 'tick', 'middle'));
    return g(inner);
  });
  if (!every && rows.length) {
    marks.push(text(0, H - 3, ordinal(rows[0].congress), 'tick'));
    if (rows.length > 1) marks.push(text(w, H - 3, ordinal(rows[rows.length - 1].congress), 'tick', 'end'));
  }
  return { w, h: H, label: 'Bills introduced per Congress', marks, targets };
}

export const congressBarsTable = ({ rows }: { rows: CongressCount[] }): DataTable => ({
  caption: 'Bills introduced per Congress',
  columns: ['Congress', 'Bills'],
  rows: rows.map((r) => [`${ordinal(r.congress)}`, r.n]),
  numeric: [false, true],
});

