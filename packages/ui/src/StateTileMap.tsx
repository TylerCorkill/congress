'use client';

import type { ReactNode } from 'react';
import { Link } from 'react-aria-components';
import { cx, focusRing } from './styles';

// A tile-grid map: one equal square per state on a 12 × 8 grid, shaded on the blue ramp
// (100 → 800) by rank (quantiles), so small states weigh the same as large ones. A tile with href
// is a link (through the app's router); a null value is a dash on a plain tile. Each tile
// reads as its code, number and label, and the whole grid is a list. Below 34rem the grid keeps
// its size and scrolls in its box.
export type StateTile = {
  /** Two-letter code, shown in the tile. */
  code: string;
  col: number;
  row: number;
  /** null: no data for this state in the scope (shown as a dash). */
  value: number | null;
  /** The number shown under the code; defaults to value. */
  text?: string;
  /** Read by screen readers after the code and shown number: "Oregon: 12 bills per member". */
  label: string;
  href?: string;
  current?: boolean;
};

// Eight steps of the sequential ramp. Text is blue-950 through 500 and white from 600,
// whichever passes 4.5:1 (500: 5.2:1 dark against 3.1:1 white).
const STEPS = [
  'bg-blue-100 text-blue-950',
  'bg-blue-200 text-blue-950',
  'bg-blue-300 text-blue-950',
  'bg-blue-400 text-blue-950',
  'bg-blue-500 text-blue-950',
  'bg-blue-600 text-white',
  'bg-blue-700 text-white',
  'bg-blue-800 text-white',
];

// The ramp step of v by rank among all values (quantiles: about an eighth of the states
// per step), so one outlier, such as a lone delegate, doesn't wash out the rest.
export function stepOf(v: number, sorted: number[]) {
  if (sorted.length < 2) return STEPS.length - 1;
  const below = sorted.findIndex((x) => x >= v);
  const rank = below < 0 ? sorted.length - 1 : below;
  return Math.min(STEPS.length - 1, Math.floor((rank / (sorted.length - 1)) * STEPS.length));
}

export function StateTileMap({
  tiles,
  legend = ['Fewer', 'More'],
  className,
  'aria-label': ariaLabel,
}: {
  tiles: StateTile[];
  /** The legend's two ends. */
  legend?: [ReactNode, ReactNode];
  className?: string;
  'aria-label': string;
}) {
  const sorted = tiles
    .map((t) => t.value)
    .filter((v): v is number => v != null)
    .sort((a, b) => a - b);
  const tile = 'flex h-full flex-col items-center justify-center rounded-tag text-small leading-4 font-bold no-underline';
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div className="max-w-full overflow-x-auto">
        <ul aria-label={ariaLabel} className="m-0 grid max-w-[880px] min-w-[34rem] list-none grid-cols-12 grid-rows-[repeat(8,3.25rem)] gap-1 p-0">
          {tiles.map((t) => {
            const shown = t.value == null ? '—' : (t.text ?? t.value.toLocaleString());
            // The accessible name is the content: what the tile shows ("OR 41", so voice
            // control can say it), then the label, read but not shown.
            const body = (
              <>
                {t.code}{' '}
                <span className="num text-caption font-normal">
                  {t.value == null ? <span aria-hidden="true">—</span> : shown}
                </span>
                <span className="sr-only">. {t.label}</span>
              </>
            );
            const tone = t.value == null ? 'bg-surface-2 text-muted' : STEPS[stepOf(t.value, sorted)];
            const ring = t.current && 'ring-2 ring-ink ring-inset';
            return (
              <li key={t.code} style={{ gridColumn: t.col, gridRow: t.row }}>
                {t.href ? (
                  <Link href={t.href} aria-current={t.current ? 'page' : undefined} className={cx(tile, tone, ring, focusRing, 'data-hovered:ring-2 data-hovered:ring-ink data-hovered:ring-inset')}>
                    {body}
                  </Link>
                ) : (
                  <span className={cx(tile, tone, ring)}>
                    {body}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 text-small text-muted" aria-hidden="true">
        <span>{legend[0]}</span>
        <span className="flex gap-0.5">
          {STEPS.map((s) => (
            <i key={s} className={cx('block h-2.5 w-6', s.split(' ')[0])} />
          ))}
        </span>
        <span>{legend[1]}</span>
      </div>
    </div>
  );
}
