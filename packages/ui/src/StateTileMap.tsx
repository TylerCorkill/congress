'use client';

import { Link } from 'react-aria-components';
import { stepOf, type StateTile, type StateTileMapProps } from './StateTileMap.types';
import { cx, focusRing } from './styles';

// A tile-grid map: one equal square per state on a 12 × 8 grid, shaded on the blue ramp
// (100 → 800) by rank (quantiles), so small states weigh the same as large ones. A tile with href
// is a link (through the app's router); a null value is a dash on a plain tile. Each tile
// reads as its code, number and label, and the whole grid is a list. Below 34rem the grid keeps
// its size and scrolls in its box.
export { stepOf };
export type { StateTile, StateTileMapProps };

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

export function StateTileMap({
  tiles,
  legend = ['Fewer', 'More'],
  className,
  'aria-label': ariaLabel,
}: StateTileMapProps) {
  const sorted = tiles
    .map((t) => t.value)
    .filter((v): v is number => v != null)
    .sort((a, b) => a - b);
  const tile = 'flex h-full flex-col items-center justify-center rounded-tag text-small leading-4 font-bold no-underline';
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      {/* The padding keeps the edge tiles' focus ring from being clipped; the margin takes it back.
          relative: the sr-only text in the tiles is positioned, and would widen the page otherwise. */}
      <div className="relative -m-1.5 overflow-x-auto p-1.5">
        <ul aria-label={ariaLabel} className="m-0 grid max-w-[880px] min-w-[34rem] list-none grid-cols-12 grid-rows-[repeat(8,3.25rem)] gap-1 p-0">
          {tiles.map((t) => {
            const shown = t.value == null ? '—' : (t.text ?? t.value.toLocaleString());
            // The accessible name is the content: what the tile shows ("OR 41", so voice
            // control can say it), then the label, read but not shown.
            const body = (
              <>
                {t.code}{' '}
                <span className="num text-chart font-normal">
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
