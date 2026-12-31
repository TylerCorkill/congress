import type { NavigateOptions } from './router';

// StateTileMap props on every platform (StateTileMap.tsx / StateTileMap.native.tsx). The
// shading and the legend's ranges are stateScale() in @congress/core/charts/fingerprint.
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
  /** What the legend's ranges count, after them: "bills per member". */
  unit?: string;
  /**
   * false leaves the numbers out of the tiles (the phone fingerprint screen, whose tiles
   * then fit the width, under 44 points); they are still read, and the legend keeps them.
   */
  numbers?: boolean;
  /** For a tile's link: {scroll: false} keeps the scroll position (on native it also replaces the page in place). */
  routerOptions?: NavigateOptions;
  /** Web only (Tailwind classes). */
  className?: string;
  'aria-label': string;
};
