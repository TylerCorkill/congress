'use client';

import type { ReactNode } from 'react';
import { DAY_MS, fmtDay, ordinal } from '@congress/core/format';
import { ChartFrame, countTicks, Legend, r1, Svg, timeTicks, tipProps } from './core';

// Charts for the Browse pages and member pages:
//   PartyMap:        roll calls by share of each party voting Yea
//   MarginBars:      roll calls in date order, bar height = Yes minus No
//   BarRows:         labelled horizontal bars (nomination pipeline, bill stages)
//   ShareBar:        one 100% bar split by row
//   MarginsChart:    Senate nomination votes by date and margin
//   CalendarHeatmap: committee meetings per day, one strip per chamber
//   RecordChart:     Congressional Record pages per issue, stacked by section
//   Treemap:         sponsored bills by policy area (optional party strip per tile)
//   MonthBars:       a small count-per-month bar strip
// They re-render as their data props grow (the charts fill in as details arrive).

const pct = (f: number) => `${Math.round(f * 100)}%`;

// ---------- party-line map ----------

// color: a CSS color for this dot (e.g. by chamber); default is by passed/failed.
export type PartyPoint = { d: number; r: number; passed: boolean; tip: ReactNode; color?: string };
export const QUADRANTS: [string, string, (p: PartyPoint) => boolean][] = [
  ['consensus', 'Consensus', (p) => p.d >= 0.5 && p.r >= 0.5],
  ['rep', 'Republican party line', (p) => p.d < 0.5 && p.r >= 0.5],
  ['dem', 'Democratic party line', (p) => p.d >= 0.5 && p.r < 0.5],
  ['against', 'Both against', (p) => p.d < 0.5 && p.r < 0.5],
];

export function PartyMap({
  points,
  onSelect,
  label = 'Each roll call by the share of Democrats and Republicans voting Yea',
  legend = [
    ['var(--c-pass)', 'Passed or agreed to'],
    ['var(--c-fail)', 'Failed'],
  ],
}: {
  points: PartyPoint[];
  onSelect: (i: number) => void;
  label?: string;
  /** Legend items; null hides it (when the card shows its own). */
  legend?: [string, string][] | null;
}) {
  // Failed votes last so the rarer color stays visible.
  const order = points.map((_, i) => i).sort((a, b) => Number(points[a].passed === false) - Number(points[b].passed === false));
  return (
    <>
      {legend && <Legend items={legend} />}
      <ChartFrame
        draw={(w) => {
          const L = 46;
          const T = 10;
          const B = 42;
          const size = Math.max(200, Math.min(w - L - 12, 440));
          const H = T + size + B;
          const x = (f: number) => r1(L + f * size);
          const y = (f: number) => r1(T + (1 - f) * size);
          const count = (pred: (p: PartyPoint) => boolean) => points.filter(pred).length;
          // Label each quadrant at its middle: the dots pile up in the corners.
          const middle: [number, number, (typeof QUADRANTS)[number]][] = [
            [0.75, 0.75, QUADRANTS[0]],
            [0.25, 0.75, QUADRANTS[1]],
            [0.75, 0.25, QUADRANTS[2]],
            [0.25, 0.25, QUADRANTS[3]],
          ];
          return (
            <Svg w={w} h={H} label={label}>
              {[0, 0.5, 1].map((f) => {
                const cls = f === 0.5 ? 'grid mid' : f ? 'grid' : 'grid base';
                return (
                  <g key={f}>
                    <line className={cls} x1={x(0)} x2={x(1)} y1={y(f)} y2={y(f)} />
                    <line className={cls} x1={x(f)} x2={x(f)} y1={y(0)} y2={y(1)} />
                    <text className="tick" x={L - 8} y={y(f) + 4} textAnchor="end">
                      {pct(f)}
                    </text>
                    <text className="tick" x={x(f)} y={y(0) + 16} textAnchor="middle">
                      {pct(f)}
                    </text>
                  </g>
                );
              })}
              <text className="tick" x={x(0.5)} y={H - 6} textAnchor="middle">
                Democrats voting Yea →
              </text>
              <text className="tick" transform={`translate(12 ${y(0.5)}) rotate(-90)`} textAnchor="middle">
                Republicans voting Yea →
              </text>
              {middle.map(([fx, fy, [key, name, pred]]) => (
                <g key={key}>
                  <text className="lbl off" x={x(fx)} y={y(fy) - 2} textAnchor="middle">
                    {name}
                  </text>
                  <text className="tick" x={x(fx)} y={y(fy) + 14} textAnchor="middle">
                    {count(pred).toLocaleString()} vote{count(pred) === 1 ? '' : 's'}
                  </text>
                </g>
              ))}
              {order.map((i) => {
                const p = points[i];
                return (
                  <circle
                    key={i}
                    className="dot"
                    r={5}
                    cx={x(p.d)}
                    cy={y(p.r)}
                    {...tipProps(p.tip, () => onSelect(i))}
                    style={{ fill: p.color || `var(${p.passed === false ? '--c-fail' : '--c-pass'})`, fillOpacity: 0.7, cursor: 'pointer' }}
                  />
                );
              })}
            </Svg>
          );
        }}
      />
    </>
  );
}

// ---------- roll-call margins ----------

// One bar per roll call in date order; height is Yes minus No (failed votes can dip below
// zero). Bars sit side by side by index, so same-day votes don't overlap; month names
// mark where each month starts.
export type MarginBar = { t: number; margin: number; color: string; tip: ReactNode };

export function MarginBars({ bars, onSelect, label = 'Each roll call by date; bar height is Yes minus No' }: { bars: MarginBar[]; onSelect: (i: number) => void; label?: string }) {
  return (
    <ChartFrame
      draw={(w) => {
        const L = 40;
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
        const shown = months.filter((m, k) => k === 0 || m.i - months[k - 1].i >= minGap);
        return (
          <Svg w={w} h={H} label={label}>
            {grid.map((m) => (
              <g key={m}>
                <line className={`grid ${m === 0 ? 'base' : ''}`} x1={L} x2={w - R} y1={y(m)} y2={y(m)} />
                <text className="tick" x={L - 8} y={y(m) + 4} textAnchor="end">
                  {m > 0 ? '+' : ''}
                  {m}
                </text>
              </g>
            ))}
            {shown.map((m) => (
              <text key={m.i} className="tick" x={r1(L + band * m.i)} y={T + PH + 16}>
                {new Date(m.t).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' })}
              </text>
            ))}
            {bars.map((b, i) => {
              const cx = L + band * (i + 0.5);
              // A tie still gets a 1px sliver above the baseline.
              const h = Math.max(1, Math.abs(y(b.margin) - y(0)));
              const top = b.margin >= 0 ? y(0) - h : y(0);
              return (
                <g key={i}>
                  <rect x={r1(cx - bw / 2)} y={r1(top)} width={r1(bw)} height={r1(h)} rx={1} style={{ fill: b.color }} />
                  <rect className="hit" x={r1(L + band * i)} y={T} width={r1(Math.max(band, 1))} height={PH} {...tipProps(b.tip, () => onSelect(i))} />
                </g>
              );
            })}
          </Svg>
        );
      }}
    />
  );
}

// ---------- labelled bars ----------

export type BarRow = { key: string; label: string; n: number; color: string; note?: string };

export function BarRows({ rows, selected = null, onPick, max }: { rows: BarRow[]; selected?: string | null; onPick?: (key: string) => void; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="bar-rows">
      {rows.map((r) => (
        <div key={r.key} className="contents">
          {onPick ? (
            <button type="button" className={`bar-label${selected === r.key ? ' active' : ''}`} aria-pressed={selected === r.key} onClick={() => onPick(r.key)}>
              {r.label}
            </button>
          ) : (
            <span className="bar-label">{r.label}</span>
          )}
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${r.n ? Math.max(0.6, (r.n / top) * 100) : 0}%`, background: r.color }} />
          </span>
          <span className="text-right text-body font-semibold tabular-nums">{r.n.toLocaleString()}</span>
          <span className="bar-note text-small text-muted">{r.note || ''}</span>
        </div>
      ))}
    </div>
  );
}

export function ShareBar({ rows }: { rows: BarRow[] }) {
  const total = rows.reduce((n, r) => n + r.n, 0) || 1;
  return (
    <div className="breakdown" aria-hidden="true">
      {rows.map((r) => (
        <span key={r.key} style={{ width: `${(r.n / total) * 100}%`, background: r.color }} />
      ))}
    </div>
  );
}

// ---------- Senate vote margins ----------

export type MarginVote = { t: number; margin: number; kind: 'confirm' | 'cloture'; passed: boolean; tip: ReactNode };

export function MarginsChart({ votes, start, end, onSelect }: { votes: MarginVote[]; start: number; end: number; onSelect: (i: number) => void }) {
  return (
    <>
      <Legend
        items={[
          ['var(--c-pass)', 'Confirmation vote'],
          ['var(--surface)', 'Cloture vote', { boxShadow: 'inset 0 0 0 2px var(--c-pass)' }],
          ['var(--c-fail)', 'Failed or rejected'],
        ]}
      />
      <ChartFrame
        draw={(w) => {
          const L = 42;
          const R = 12;
          const T = 10;
          const PH = 220;
          const B = 24;
          const H = T + PH + B;
          const lo = Math.min(-10, Math.floor(Math.min(...votes.map((v) => v.margin), 0) / 10) * 10);
          const hi = Math.max(60, Math.ceil(Math.max(...votes.map((v) => v.margin), 0) / 10) * 10);
          const x = (t: number) => r1(L + ((t - start) / Math.max(DAY_MS, end - start)) * (w - L - R));
          const y = (m: number) => r1(T + (1 - (m - lo) / (hi - lo)) * PH);
          const step = hi - lo > 80 ? 20 : 10;
          const grid = [];
          for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) grid.push(m);
          return (
            <Svg w={w} h={H} label="Senate nomination votes by date and margin">
              {grid.map((m) => (
                <g key={m}>
                  <line className={`grid ${m === 0 ? 'base' : ''}`} x1={L} x2={w - R} y1={y(m)} y2={y(m)} />
                  <text className="tick" x={L - 8} y={y(m) + 4} textAnchor="end">
                    {m > 0 ? '+' : ''}
                    {m}
                  </text>
                </g>
              ))}
              {timeTicks(start, end, Math.max(2, Math.floor((w - L) / 80))).map((tk) => (
                <text key={tk.t} className="tick" x={x(tk.t)} y={T + PH + 16} textAnchor="middle">
                  {tk.label}
                </text>
              ))}
              {votes.map((v, i) => {
                const color = `var(${v.passed ? '--c-pass' : '--c-fail'})`;
                const style = v.kind === 'cloture' ? { fill: 'var(--surface)', stroke: color, strokeWidth: 2 } : { fill: color };
                return <circle key={i} r={4.5} cx={x(v.t)} cy={y(v.margin)} {...tipProps(v.tip, () => onSelect(i))} style={{ ...style, cursor: 'pointer' }} />;
              })}
            </Svg>
          );
        }}
      />
    </>
  );
}

// ---------- committee calendar ----------

const LEVELS = [0, 1, 3, 6, 10]; // meetings per day for each shade step
const SHADE = [0, 0.25, 0.45, 0.7, 1];
const levelOf = (n: number) => LEVELS.reduce((lv, min, i) => (n >= min ? i : lv), 0);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type CalendarMeeting = { title?: string };
export type CalendarStrip<M extends CalendarMeeting> = { name: string; days: Map<number, M[]> };

export function CalendarHeatmap<M extends CalendarMeeting>({
  strips,
  start,
  weeks,
  today,
  onPick,
}: {
  strips: CalendarStrip<M>[];
  start: number;
  weeks: number;
  today: number;
  onPick: (p: { t: number; list: M[]; strip: string }) => void;
}) {
  return (
    <>
      <div className="legend chart-legend">
        <span>Fewer</span>
        {LEVELS.map((_, lv) => (
          <span key={lv}>
            <i style={{ ...(lv ? { background: 'var(--accent)', opacity: SHADE[lv] } : { background: 'var(--surface-2)' }), borderRadius: 3 }} />
          </span>
        ))}
        <span>More</span>
      </div>
      <ChartFrame
        draw={(w) => {
          const L = 34;
          const cell = Math.max(8, Math.min(22, Math.floor((w - L) / weeks) - 3));
          const pitch = cell + 3;
          const stripH = 7 * pitch + 30;
          const H = strips.length * stripH + 16; // + a row of month labels
          const months = [];
          for (let wk = 0; wk < weeks; wk++) {
            const t0 = start + wk * 7 * DAY_MS;
            if (wk === 0 || new Date(t0).getUTCMonth() !== new Date(t0 - 7 * DAY_MS).getUTCMonth())
              months.push(
                <text key={wk} className="tick" x={L + wk * pitch} y={H - 2}>
                  {new Date(t0).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' })}
                </text>,
              );
          }
          return (
            <Svg w={w} h={H} label="Committee meetings per day">
              {strips.map((strip, si) => {
                const top = si * stripH;
                const total = [...strip.days.values()].reduce((n, l) => n + l.length, 0);
                const cells = [];
                for (let wk = 0; wk < weeks; wk++) {
                  for (let d = 0; d < 7; d++) {
                    const t = start + (wk * 7 + d) * DAY_MS;
                    const list = strip.days.get(t) || [];
                    const lv = levelOf(list.length);
                    const tip = (
                      <>
                        <b>
                          {strip.name} · {fmtDay(t)}
                        </b>
                        <div>{list.length ? `${list.length} meeting${list.length === 1 ? '' : 's'}` : 'No meetings'}</div>
                        {list.length > 0 && (
                          <>
                            <ul>
                              {list.slice(0, 5).map((m, i) => (
                                <li key={i}>{m.title || 'Untitled'}</li>
                              ))}
                            </ul>
                            {list.length > 5 && <div className="muted">and {list.length - 5} more</div>}
                            <div className="muted">Click to list them</div>
                          </>
                        )}
                      </>
                    );
                    cells.push(
                      <rect
                        key={`${wk}-${d}`}
                        x={L + wk * pitch}
                        y={top + 22 + d * pitch}
                        width={cell}
                        height={cell}
                        rx={2.5}
                        {...tipProps(tip, list.length ? () => onPick({ t, list, strip: strip.name }) : undefined)}
                        style={{
                          ...(lv ? { fill: 'var(--accent)', fillOpacity: SHADE[lv] } : { fill: 'var(--surface-2)' }),
                          ...(t === today ? { stroke: 'var(--text)', strokeWidth: 1.5 } : {}),
                          cursor: list.length ? 'pointer' : undefined,
                        }}
                      />,
                    );
                  }
                }
                return (
                  <g key={strip.name}>
                    <text className="lbl" x={0} y={top + 13}>
                      {strip.name}
                    </text>
                    <text className="tick" x={L + 70} y={top + 13}>
                      {total.toLocaleString()} meeting{total === 1 ? '' : 's'}
                    </text>
                    {[0, 2, 4].map((d) => (
                      <text key={d} className="tick" x={0} y={top + 22 + d * pitch + cell - 2}>
                        {DAYS[d]}
                      </text>
                    ))}
                    {cells}
                  </g>
                );
              })}
              {months}
            </Svg>
          );
        }}
      />
    </>
  );
}

// ---------- Congressional Record pages ----------

export const RECORD_SECTIONS = [
  ['senate', 'Senate', 'var(--accent)'],
  ['house', 'House', 'var(--c-house)'],
  ['ext', 'Extensions of Remarks', 'var(--c-ext)'],
  ['digest', 'Daily Digest', 'var(--c-other)'],
] as const;
export type RecordPages = Record<(typeof RECORD_SECTIONS)[number][0], number>;
export type RecordIssueBar = { label: string; short: string; pages: RecordPages; tip: ReactNode };

export function RecordChart({ issues, onSelect }: { issues: RecordIssueBar[]; onSelect: (i: number) => void }) {
  return (
    <>
      <Legend items={RECORD_SECTIONS.map(([, n, c]) => [c, n])} />
      <ChartFrame
        draw={(w) => {
          const L = 40;
          const R = 8;
          const T = 10;
          const PH = 200;
          const B = 34;
          const H = T + PH + B;
          const totals = issues.map((d) => RECORD_SECTIONS.reduce((n, [k]) => n + (d.pages[k] || 0), 0));
          const ticks = countTicks(Math.max(...totals, 10));
          const top = ticks[ticks.length - 1];
          const y = (v: number) => r1(T + PH - (v / top) * PH);
          const band = (w - L - R) / Math.max(1, issues.length);
          const bw = Math.max(2, Math.min(28, band * 0.72));
          const every = Math.max(1, Math.ceil((issues.length * 52) / (w - L)));
          return (
            <Svg w={w} h={H} label="Congressional Record pages per issue by section">
              {ticks.map((v) => (
                <g key={v}>
                  <line className={`grid ${v ? '' : 'base'}`} x1={L} x2={w - R} y1={y(v)} y2={y(v)} />
                  <text className="tick" x={L - 8} y={y(v) + 4} textAnchor="end">
                    {v}
                  </text>
                </g>
              ))}
              {issues.map((d, i) => {
                const cx = L + band * (i + 0.5);
                let acc = 0;
                return (
                  <g key={i}>
                    {RECORD_SECTIONS.map(([k, , color]) => {
                      const n = d.pages[k] || 0;
                      if (!n) return null;
                      const el = <rect key={k} className="seg" x={r1(cx - bw / 2)} y={y(acc + n)} width={r1(bw)} height={r1(y(acc) - y(acc + n))} style={{ fill: color }} />;
                      acc += n;
                      return el;
                    })}
                    {i % every === 0 && (
                      <>
                        <text className="tick" x={r1(cx)} y={T + PH + 15} textAnchor="middle">
                          {d.label}
                        </text>
                        <text className="tick faint" x={r1(cx)} y={T + PH + 29} textAnchor="middle">
                          {d.short}
                        </text>
                      </>
                    )}
                    <rect className="hit" x={r1(L + band * i)} y={T} width={r1(band)} height={PH} {...tipProps(d.tip, () => onSelect(i))} />
                  </g>
                );
              })}
            </Svg>
          );
        }}
      />
    </>
  );
}

// ---------- treemap ----------

// split: the tile's count by sponsor party, drawn as a thin D/R/I strip along its foot.
export type Tile = { key: string; name: string; n: number; tip: ReactNode; split?: { D: number; R: number; I: number } };
type Placed = Tile & { a: number; x: number; y: number; w: number; h: number };

// Squarified treemap layout (Bruls et al.): items sorted by value, descending.
function squarify(items: Tile[], x: number, y: number, w: number, h: number): Placed[] {
  const total = items.reduce((n, d) => n + d.n, 0) || 1;
  let rest = items.map((d) => ({ ...d, a: (d.n / total) * w * h, x: 0, y: 0, w: 0, h: 0 }));
  const out: Placed[] = [];
  const worst = (row: Placed[], side: number) => {
    const sum = row.reduce((n, d) => n + d.a, 0);
    const max = Math.max(...row.map((d) => d.a));
    const min = Math.min(...row.map((d) => d.a));
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };
  while (rest.length) {
    const side = Math.min(w, h);
    const row = [rest[0]];
    let i = 1;
    while (i < rest.length && worst([...row, rest[i]], side) <= worst(row, side)) row.push(rest[i++]);
    const thick = row.reduce((n, d) => n + d.a, 0) / side;
    let off = 0;
    for (const d of row) {
      const len = d.a / thick;
      out.push(w >= h ? { ...d, x, y: y + off, w: thick, h: len } : { ...d, x: x + off, y, w: len, h: thick });
      off += len;
    }
    if (w >= h) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
    rest = rest.slice(i);
  }
  return out;
}

export function Treemap({
  tiles,
  selected,
  onPick,
  height = 240,
  label = 'Sponsored bills by policy area',
}: {
  tiles: Tile[];
  selected: string | null;
  onPick: (key: string) => void;
  height?: number;
  label?: string;
}) {
  return (
    <ChartFrame
      draw={(w) => {
        const rects = squarify(
          tiles.filter((t) => t.n > 0),
          0,
          0,
          w,
          height,
        );
        return (
          <Svg w={w} h={height} label={label}>
            {rects.map((r, i) => {
              const op = 0.55 - (0.4 * i) / Math.max(1, rects.length - 1);
              const sel = r.key === selected;
              const maxChars = Math.floor((r.w - 16) / 7);
              const name = r.name.length > maxChars ? r.name.slice(0, maxChars - 1) + '…' : r.name;
              return (
                <g key={r.key} {...tipProps(r.tip, () => onPick(r.key))}>
                  <rect
                    x={r1(r.x + 1)}
                    y={r1(r.y + 1)}
                    width={r1(Math.max(0, r.w - 2))}
                    height={r1(Math.max(0, r.h - 2))}
                    rx={4}
                    style={{ fill: 'var(--accent)', fillOpacity: r1(op * 100) / 100, ...(sel ? { stroke: 'var(--text)', strokeWidth: 2 } : {}) }}
                  />
                  {r.split && r.w > 40 && r.h > 52 && <PartyStrip x={r.x + 9} y={r.y + r.h - 12} w={r.w - 18} split={r.split} />}
                  {r.w > 64 && r.h > 34 && (
                    <>
                      <text className="lbl" x={r1(r.x + 9)} y={r1(r.y + 19)}>
                        {name}
                      </text>
                      <text className="tick" x={r1(r.x + 9)} y={r1(r.y + 34)} style={{ fill: 'var(--text)', opacity: 0.85 }}>
                        {r.n}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </Svg>
        );
      }}
    />
  );
}

// A tile's count split by party: D, R, I left to right.
function PartyStrip({ x, y, w, split }: { x: number; y: number; w: number; split: { D: number; R: number; I: number } }) {
  const total = split.D + split.R + split.I;
  if (!total) return null;
  let at = x;
  return (
    <g aria-hidden="true">
      {(['D', 'R', 'I'] as const).map((p) => {
        const len = (split[p] / total) * w;
        const el = len > 0 && <rect key={p} x={r1(at)} y={r1(y)} width={r1(len)} height={4} style={{ fill: `var(--c-${p})` }} />;
        at += len;
        return el;
      })}
    </g>
  );
}

// ---------- monthly counts ----------

export function MonthBars({ months }: { months: { t: number; n: number }[] }) {
  return (
    <ChartFrame
      draw={(w) => {
        const T = 4;
        const PH = 52;
        const B = 16;
        const H = T + PH + B;
        const max = Math.max(1, ...months.map((m) => m.n));
        const band = w / Math.max(1, months.length);
        const f = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
        return (
          <Svg w={w} h={H} label="Bills introduced per month">
            {months.map((m, i) => {
              const h = (m.n / max) * PH;
              const tip = (
                <>
                  <b>{new Date(m.t).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
                  <div>
                    {m.n} bill{m.n === 1 ? '' : 's'} introduced
                  </div>
                </>
              );
              return (
                <g key={m.t}>
                  <rect x={r1(band * i + 1)} y={r1(T + PH - h)} width={r1(Math.max(1, band - 2))} height={r1(h)} rx={1.5} style={{ fill: 'var(--accent)' }} />
                  <rect className="hit" x={r1(band * i)} y={T} width={r1(band)} height={PH} {...tipProps(tip)} />
                </g>
              );
            })}
            {months.length > 0 && (
              <>
                <text className="tick" x={0} y={H - 3}>
                  {f(months[0].t)}
                </text>
                <text className="tick" x={w} y={H - 3} textAnchor="end">
                  {f(months[months.length - 1].t)}
                </text>
              </>
            )}
          </Svg>
        );
      }}
    />
  );
}

// ---------- counts per Congress ----------

// One bar per Congress, oldest to newest (MonthBars' sibling for a whole career). Every
// Congress gets its label when the bars are wide enough, otherwise only the first and last.
export function CongressBars({ rows, onPick }: { rows: { congress: number; n: number }[]; onPick?: (congress: number) => void }) {
  return (
    <ChartFrame
      draw={(w) => {
        const T = 4;
        const PH = 52;
        const B = 16;
        const H = T + PH + B;
        const max = Math.max(1, ...rows.map((r) => r.n));
        const band = w / Math.max(1, rows.length);
        const every = band >= 34;
        return (
          <Svg w={w} h={H} label="Bills introduced per Congress">
            {rows.map((r, i) => {
              const h = (r.n / max) * PH;
              const tip = (
                <>
                  <b>{ordinal(r.congress)} Congress</b>
                  <div>
                    {r.n} bill{r.n === 1 ? '' : 's'} introduced
                  </div>
                  {onPick && r.n > 0 && <div className="muted">Click to show this Congress</div>}
                </>
              );
              return (
                <g key={r.congress}>
                  <rect x={r1(band * i + 1)} y={r1(T + PH - h)} width={r1(Math.max(1, band - 2))} height={r1(h)} rx={1.5} style={{ fill: 'var(--accent)' }} />
                  <rect className="hit" x={r1(band * i)} y={T} width={r1(band)} height={PH} {...tipProps(tip, onPick && r.n > 0 ? () => onPick(r.congress) : undefined)} />
                  {every && (
                    <text className="tick" x={r1(band * i + band / 2)} y={H - 3} textAnchor="middle">
                      {ordinal(r.congress)}
                    </text>
                  )}
                </g>
              );
            })}
            {!every && rows.length > 0 && (
              <>
                <text className="tick" x={0} y={H - 3}>
                  {ordinal(rows[0].congress)}
                </text>
                {rows.length > 1 && (
                  <text className="tick" x={w} y={H - 3} textAnchor="end">
                    {ordinal(rows[rows.length - 1].congress)}
                  </text>
                )}
              </>
            )}
          </Svg>
        );
      }}
    />
  );
}
