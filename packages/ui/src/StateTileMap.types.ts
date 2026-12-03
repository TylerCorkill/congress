import type { ReactNode } from 'react';

// StateTileMap props on every platform (StateTileMap.tsx / StateTileMap.native.tsx) and
// the shading both use.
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

export type StateTileMapProps = {
  tiles: StateTile[];
  /** The legend's two ends. */
  legend?: [ReactNode, ReactNode];
  /** Web only (Tailwind classes). */
  className?: string;
  'aria-label': string;
};

/** The blue ramp steps of the eight shades, with their text (blue-950 through 500, white from 600). */
export const STEP_RAMP = [
  [100, 950],
  [200, 950],
  [300, 950],
  [400, 950],
  [500, 950],
  [600, 'white'],
  [700, 'white'],
  [800, 'white'],
] as const;
export const STEP_COUNT = STEP_RAMP.length;

// The ramp step of v by rank among all values (quantiles: about an eighth of the states
// per step), so one outlier, such as a lone delegate, doesn't wash out the rest.
export function stepOf(v: number, sorted: number[]) {
  if (sorted.length < 2) return STEP_COUNT - 1;
  const below = sorted.findIndex((x) => x >= v);
  const rank = below < 0 ? sorted.length - 1 : below;
  return Math.min(STEP_COUNT - 1, Math.floor((rank / (sorted.length - 1)) * STEP_COUNT));
}
