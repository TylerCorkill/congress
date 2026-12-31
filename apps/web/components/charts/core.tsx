'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTrack, type ChartName } from '@congress/core/analytics';
import type { DataTable, LegendItem } from '@congress/core/charts/scene';
import { hideTip, showTip } from './tooltip';

// Shared plumbing for the hand-written SVG charts (no chart library). The geometry is in
// @congress/core/charts/* (shared with the native app); draw.tsx turns it into <svg>.
// Colors come from the --c-D / --c-R / --c-I, --yes / --no tokens in app/globals.css.

export { countTicks, r1, timeTicks } from '@congress/core/charts/scene';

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

// A chart frame: a full-width div that renders `draw(width)` once it has a width. With
// `table`, a "Show data table" button follows the chart: visually hidden until it has
// keyboard focus (so the chart looks as before), and screen readers reach it after the image.
// `name` is what usage events call the chart (@congress/core/analytics).
export function ChartFrame({ name, draw, table, className = '' }: { name: ChartName; draw: (w: number) => ReactNode; table?: () => DataTable; className?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  return (
    <div ref={ref} className={`chart ${className}`}>
      {w > 0 && draw(w)}
      {w > 0 && table && <DataTableToggle name={name} table={table} />}
    </div>
  );
}

export function DataTableToggle({ name, table }: { name: ChartName; table: () => DataTable }) {
  const track = useTrack();
  const [open, setOpen] = useState(false);
  const t = open ? table() : null;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) track('chart', { chart: name, action: 'table' });
          setOpen(!open);
        }}
        className={open ? 'mt-2' : 'sr-only focus-visible:not-sr-only focus-visible:mt-2'}
      >
        {open ? 'Hide data table' : 'Show data table'}
      </button>
      {t && (
        <div className="mt-2 max-h-80 overflow-auto rounded-control border border-line" tabIndex={0} role="region" aria-label={t.caption}>
          <table className="w-full border-collapse text-small">
            <caption className="sr-only">{t.caption}</caption>
            <thead>
              <tr>
                {t.columns.map((c, i) => (
                  <th key={i} scope="col" className={`sticky top-0 bg-surface-2 px-3 py-1.5 font-semibold ${t.numeric?.[i] ? 'text-right' : 'text-left'}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  {r.map((c, j) => (
                    <td key={j} className={`px-3 py-1 ${t.numeric?.[j] ? 'num text-right' : ''}`}>
                      {typeof c === 'number' ? c.toLocaleString() : c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!t.rows.length && <p className="m-0 px-3 py-2 text-small text-muted">No data.</p>}
        </div>
      )}
    </>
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

/** A core LegendItem list as <Legend> items (a ring is an outlined swatch). */
export const legendOf = (items: LegendItem[]): [string, string, React.CSSProperties?][] =>
  items.map((it) => (it.shape === 'ring' ? ['var(--surface)', it.text, { boxShadow: `inset 0 0 0 2px ${it.color}` }] : [it.color, it.text]));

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
