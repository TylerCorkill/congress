import type { CountValue } from './CountList.types';
import type { NavigateOptions } from './router';

// StatTiles' props on every platform (StatTiles.tsx / StatTiles.native.tsx).
export type StatTile = {
  label: string;
  /** A number is written with commas ("20,654"); a string as given. */
  value: CountValue;
  /** The tile opens this page, through the app's router. */
  href?: string;
  /** The tile does this when pressed (on native, in place of opening href). */
  onPress?: () => void;
};

export type StatTilesProps = {
  /** One to four, in order; 0 is a count. None draws nothing. */
  items: StatTile[];
  /** For a tile's href: {scroll: false} keeps the scroll position (on native it also replaces the page in place). */
  routerOptions?: NavigateOptions;
  /** Web only (Tailwind classes). */
  className?: string;
};
