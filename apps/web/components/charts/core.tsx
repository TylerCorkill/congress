'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DAY_MS } from '@congress/core/format';
import { hideTip, showTip } from './tooltip';

// Shared plumbing for the hand-written SVG charts (no chart library). Colors come
// from the --c-D / --c-R / --c-I, --yes / --no tokens in app/globals.css.

export const r1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });

// The container's pixel width, updated on resize. Charts draw at this width.
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.clientWidth);
      setWidth((old) => {
        if (w && w !== old) hideTip();
        return w || old;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// A chart frame: a full-width div that renders `draw(width)` once it has a width.
export function ChartFrame({ draw, className = '' }: { draw: (w: number) => ReactNode; className?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} className={`chart ${className}`}>
      {w > 0 && draw(w)}
    </div>
  );
}

export function Svg({ w, h, label, children }: { w: number; h: number; label: string; children: ReactNode }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} onPointerLeave={hideTip}>
      {children}
    </svg>
  );
}

// Props for a hover/click target that shows `tip`.
export const tipProps = (tip: ReactNode, onClick?: () => void) => ({
  onPointerMove: (e: React.PointerEvent) => showTip(tip, e),
  onPointerLeave: hideTip,
  ...(onClick ? { onClick, style: { cursor: 'pointer' } } : {}),
});

export function Legend({ items }: { items: [color: string, text: string, style?: React.CSSProperties][] }) {
  return (
    <div className="legend chart-legend">
      {items.map(([color, text, style]) => (
        <span key={text}>
          <i style={{ background: color, ...style }} />
          {text}
        </span>
      ))}
    </div>
  );
}

// Calendar-aligned ticks: days, weeks, then months/years.
export function timeTicks(t0: number, t1: number, maxTicks: number): { t: number; label: string }[] {
  const span = t1 - t0;
  for (const d of [1, 2, 7, 14]) {
    if (span / (d * DAY_MS) > maxTicks) continue;
    const out = [];
    for (let t = Math.ceil(t0 / DAY_MS) * DAY_MS; t <= t1; t += d * DAY_MS) out.push({ t, label: fmt(t, { month: 'short', day: 'numeric' }) });
    return out;
  }
  for (const m of [1, 2, 3, 6, 12, 24, 48]) {
    if (span / (m * 30.44 * DAY_MS) > maxTicks) continue;
    const s = new Date(t0);
    const out: { t: number; label: string }[] = [];
    for (let idx = s.getUTCFullYear() * 12 + s.getUTCMonth(); ; idx++) {
      const t = Date.UTC(Math.floor(idx / 12), idx % 12, 1);
      if (t > t1) break;
      if (t < t0 || idx % m) continue;
      const jan = idx % 12 === 0;
      out.push({
        t,
        label: m >= 12 ? fmt(t, { year: 'numeric' }) : fmt(t, jan || !out.length ? { month: 'short', year: 'numeric' } : { month: 'short' }),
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
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) as number);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const out = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}

// A small key/value table for tooltips, with a colored dot per row.
export function TipTable({ rows }: { rows: [color: string | null, ...cells: ReactNode[]][] }) {
  return (
    <table>
      <tbody>
        {rows.map(([color, first, ...rest], i) => (
          <tr key={i}>
            <td>
              {color && <i style={{ background: color }} />}
              {first}
            </td>
            {rest.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
