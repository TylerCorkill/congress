import { DAY_MS } from '../format';

// The charts' shared vocabulary. Every chart is a pure function from its data (and the
// width it gets) to a Scene: the marks to draw in a w × h box, plus the tooltip of each
// interactive mark as plain data. The web draws a Scene as <svg> (apps/web/components/
// charts/draw.tsx) and the app with react-native-svg (apps/mobile/src/charts/draw.tsx), so
// both compute the same thing; only the drawing and the pointer handling differ.
//
// Colours are CSS custom properties, `var(--c-D)`, `var(--accent)`, `var(--color-blue-300)`:
// the web uses them as they are, the app resolves them against @congress/ui/tokens for the
// colour scheme (resolveColor in apps/mobile/src/charts/colors.ts). Mark classes (`grid`,
// `tick`, `lbl`, `dot`, ...) are the web's `.chart` classes in app/globals.css; the app
// maps each to the same stroke, fill and type (CLASS_STYLES in the app's draw.tsx).

/** A CSS colour, normally `var(--token)`. */
export type Color = string;

/** The colour roles the Browse collection charts may draw with: neutrals and the accent. A
 *  party or vote colour, or an old palette name, is not one (the tests of those charts, here
 *  and in @congress/ui, fail on it). */
export const CHART_ROLES: readonly string[] = ['text', 'muted', 'mark', 'border', 'border-strong', 'scale-1', 'scale-2', 'scale-3', 'scale-4', 'scale-5', 'bg', 'surface', 'accent'];
/** The figures on a scale step (the calendar's counts): text colours only. */
export const CHART_ON_SCALE_ROLES: readonly string[] = ['on-scale-low', 'on-scale-high'];

export type MarkStyle = {
  fill?: Color;
  fillOpacity?: number;
  stroke?: Color;
  strokeOpacity?: number;
  strokeWidth?: number;
  opacity?: number;
};

type MarkBase = {
  /** Space-separated chart classes: 'grid base', 'tick faint', 'lbl off', 'hit', ... */
  cls?: string;
  style?: MarkStyle;
  /** This mark shows targets[target]'s tip (and is its tap/click area). */
  target?: number;
};

export type Mark =
  | (MarkBase & { kind: 'line'; x1: number; x2: number; y1: number; y2: number })
  | (MarkBase & { kind: 'rect'; x: number; y: number; width: number; height: number; rx?: number })
  | (MarkBase & { kind: 'circle'; cx: number; cy: number; r: number })
  | (MarkBase & { kind: 'path'; d: string })
  | (MarkBase & { kind: 'text'; x?: number; y?: number; text: string; anchor?: 'start' | 'middle' | 'end'; transform?: string })
  | (MarkBase & { kind: 'g'; marks: Mark[]; hidden?: boolean });

// ---------- tooltips as data ----------

/** Inline text: plain, or bold. */
export type TipRun = string | { b: string };
export type TipText = string | TipRun[];
/** A tooltip table row: a colour dot (or none), then the cells. */
export type TipRow = [color: Color | null, ...cells: (string | number)[]];
export type TipBlock =
  /** Inline, at the top: the title (`[{ b: 'Roll 12' }, ' · Jan 3']`). */
  | { head: TipRun[] }
  /** A line; muted is the secondary grey. */
  | { text: TipText; muted?: boolean }
  | { list: TipText[] }
  | { table: TipRow[] }
  /** What clicking the mark does ("Click to open"). The web shows it as a muted line; the
   *  app shows the target's action as a button instead, labelled from it (hintAction). */
  | { hint: string };
export type Tip = TipBlock[];

/** "Click to open the issue" → "Open the issue": the app's action button label. */
export const hintAction = (tip: Tip) => {
  const h = tip.find((b): b is { hint: string } => 'hint' in b)?.hint;
  if (!h) return 'Open';
  const s = h.replace(/^(click|tap) to /i, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** A tip's plain text, one block per line (for accessibility labels). */
export const tipText = (tip: Tip) =>
  tip
    .map((b) =>
      'head' in b ? runsText(b.head) : 'text' in b ? runsText(b.text) : 'list' in b ? b.list.map(runsText).join('; ') : 'table' in b ? b.table.map(([, ...c]) => c.join(' ')).join('; ') : '',
    )
    .filter(Boolean)
    .join('. ');
export const runsText = (t: TipText) => (typeof t === 'string' ? t : t.map((r) => (typeof r === 'string' ? r : r.b)).join(''));

// ---------- the scene ----------

/** A mark's interaction: its tip, and `pick`, what choosing it passes to the chart's
 *  onSelect/onPick (no pick: the tip only). */
export type Target<P = number> = { tip: Tip; pick?: P };

/** A crosshair over an area (the support chart): the nearest point by x shows its marks and tip. */
export type Scrub = { x: number; y: number; width: number; height: number; points: { x: number; tip: Tip; marks: Mark[] }[] };

export type Scene<P = number> = {
  w: number;
  h: number;
  /** The SVG's accessible name. */
  label: string;
  marks: Mark[];
  targets: Target<P>[];
  scrub?: Scrub;
};

/** A legend entry: swatch colour, text, and its shape (dot by default; ring = an outline). */
export type LegendItem = { color: Color; text: string; shape?: 'dot' | 'ring' | 'cross' | 'square'; opacity?: number };

/** A chart's data as a table: the screen-reader / "View as table" fallback. */
export type DataTable = { caption: string; columns: string[]; rows: (string | number)[][]; numeric?: boolean[] };

// ---------- scales ----------

export const r1 = (n: number) => Math.round(n * 10) / 10;
export const fmtUTC = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
export const pct = (f: number) => `${Math.round(f * 100)}%`;
export const s = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

// Calendar-aligned ticks: days, weeks, then months/years.
export function timeTicks(t0: number, t1: number, maxTicks: number): { t: number; label: string }[] {
  const span = t1 - t0;
  for (const d of [1, 2, 7, 14]) {
    if (span / (d * DAY_MS) > maxTicks) continue;
    const out = [];
    for (let t = Math.ceil(t0 / DAY_MS) * DAY_MS; t <= t1; t += d * DAY_MS) out.push({ t, label: fmtUTC(t, { month: 'short', day: 'numeric' }) });
    return out;
  }
  for (const m of [1, 2, 3, 6, 12, 24, 48]) {
    if (span / (m * 30.44 * DAY_MS) > maxTicks) continue;
    const st = new Date(t0);
    const out: { t: number; label: string }[] = [];
    for (let idx = st.getUTCFullYear() * 12 + st.getUTCMonth(); ; idx++) {
      const t = Date.UTC(Math.floor(idx / 12), idx % 12, 1);
      if (t > t1) break;
      if (t < t0 || idx % m) continue;
      const jan = idx % 12 === 0;
      out.push({
        t,
        label: m >= 12 ? fmtUTC(t, { year: 'numeric' }) : fmtUTC(t, jan || !out.length ? { month: 'short', year: 'numeric' } : { month: 'short' }),
      });
    }
    return out;
  }
  return [];
}

// Integer ticks from 0 with a 1/2/5 step.
export function countTicks(max: number, n = 4): number[] {
  const raw = Math.max(1, max) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * p).find((v) => v >= raw) as number);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const out = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}

// ---------- mark helpers ----------

export const line = (x1: number, x2: number, y1: number, y2: number, cls?: string, style?: MarkStyle): Mark => ({ kind: 'line', x1, x2, y1, y2, cls, style });
export const text = (x: number | undefined, y: number | undefined, t: string, cls: string, anchor?: 'middle' | 'end', style?: MarkStyle): Mark => ({
  kind: 'text',
  x,
  y,
  text: t,
  cls,
  anchor,
  style,
});
export const rect = (x: number, y: number, width: number, height: number, extra: Partial<Omit<Extract<Mark, { kind: 'rect' }>, 'kind'>> = {}): Mark => ({
  kind: 'rect',
  x,
  y,
  width,
  height,
  ...extra,
});
export const g = (marks: Mark[], extra: { target?: number; hidden?: boolean } = {}): Mark => ({ kind: 'g', marks, ...extra });
