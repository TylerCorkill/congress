'use client';

import { Link } from 'react-aria-components';
import { stateScale, tileText } from '@congress/core/charts/fingerprint';
import type { StateTile, StateTileMapProps } from './StateTileMap.types';
import { cx, focusRing } from './styles';

// A tile-grid map: one equal square per state on a 12 × 8 grid, in five neutral steps by
// rank, so small states weigh the same as large ones, with a legend of the steps' ranges.
// 0 is a plain tile outside the steps; a null value is a dash on one. A tile with href is a
// link (through the app's router). Each tile reads as its code, number and label, and the
// whole grid is a list. It fits the width; below 700px the numbers are only read.
export type { StateTile, StateTileMapProps };

const STEPS = [
  'bg-scale-1 text-on-scale-low',
  'bg-scale-2 text-on-scale-low',
  'bg-scale-3 text-on-scale-low',
  'bg-scale-4 text-on-scale-high',
  'bg-scale-5 text-on-scale-high',
];
// 0 and no data: the page's own colour, so it differs from the first step.
const PLAIN = 'bg-bg text-muted';
const toneOf = (step: number) => STEPS[step] ?? PLAIN;

export function StateTileMap({ tiles, unit, numbers = true, routerOptions, className, 'aria-label': ariaLabel }: StateTileMapProps) {
  const { stepOf, legend } = stateScale(tiles);
  const tile =
    'relative flex size-full forced-color-adjust-none flex-col items-center justify-center border border-mark text-chart leading-tight font-bold no-underline tablet:text-caption';
  return (
    <div className={cx('flex min-w-0 flex-col gap-3', className)}>
      <ul aria-label={ariaLabel} className="m-0 grid w-full max-w-[880px] list-none grid-cols-12 gap-1 p-0">
        {tiles.map((t) => {
          const shown = tileText(t);
          // The accessible name is the content: what the tile shows ("OR 41", so voice
          // control can say it), then the label, read but not shown.
          const body = (
            <>
              {t.code}{' '}
              <span className={cx('num text-chart font-normal', numbers ? 'max-tablet:sr-only' : 'sr-only')}>{t.value == null ? <span aria-hidden="true">{shown}</span> : shown}</span>
              <span className="sr-only">. {t.label}</span>
            </>
          );
          const tone = toneOf(t.value == null ? -1 : stepOf(t.value));
          // The chosen state: a ring inside the tile, in its text colour.
          const ring = t.current && 'ring-3 ring-current ring-inset';
          return (
            <li key={t.code} className="aspect-square" style={{ gridColumn: t.col, gridRow: t.row }}>
              {t.href ? (
                <Link
                  href={t.href}
                  routerOptions={routerOptions}
                  aria-current={t.current ? 'page' : undefined}
                  className={cx(tile, tone, ring, focusRing, !t.current && 'data-hovered:ring-2 data-hovered:ring-current data-hovered:ring-inset')}
                >
                  {body}
                </Link>
              ) : (
                <span className={cx(tile, tone, ring)}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-caption">
        <ul aria-label="Legend" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
          {legend.map(({ step, label }) => (
            <li key={step} className="num flex items-center gap-2">
              <span aria-hidden="true" className={cx('size-3.5 flex-none border border-mark forced-color-adjust-none', toneOf(step))} />
              {label}
            </li>
          ))}
        </ul>
        {unit && <span className="text-muted">{unit}</span>}
      </div>
    </div>
  );
}
