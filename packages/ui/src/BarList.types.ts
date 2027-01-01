// BarList props on every platform (BarList.tsx / BarList.native.tsx).

export type BarItem = {
  id: string;
  label: string;
  value: number;
  /** A row that leads somewhere. */
  href?: string;
  /** A muted line under the bar. */
  note?: string;
  /** With onSelect: a row that can't be chosen (nothing behind it). */
  disabled?: boolean;
};

export type BarListProps = {
  /** The list's name for screen readers. */
  label: string;
  /** Drawn in the order given (largest first is the caller's job), all of them. */
  items: BarItem[];
  /** The chosen row's id, with onSelect. */
  selected?: string | null;
  /** Makes every row a choice that is on or off; choosing the chosen one gives null. */
  onSelect?: (id: string | null) => void;
  /** Web only (Tailwind classes). */
  className?: string;
};

export const barValue = (value: number) => value.toLocaleString('en-US');

/** A bar's width in percent of the longest; 0 means no bar. */
export const barPct = (value: number, items: BarItem[]) => (value > 0 ? (value / Math.max(...items.map((i) => i.value))) * 100 : 0);
