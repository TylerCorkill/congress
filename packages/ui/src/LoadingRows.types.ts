// LoadingRows' props on every platform (LoadingRows.tsx / .native.tsx).
export type LoadingRowsProps = {
  /** How many placeholder rows (4); 0 shows only the label. */
  rows?: number;
  /** Shown under the rows and announced: "Loading bills". */
  label: string;
  /** Web only: no live region, because a status line on the page says the label. */
  silent?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
};

// The title bar's width in each row, in percent, repeating; the meta bar is half of it.
const WIDTHS = [72, 55, 83, 48, 66, 77, 59];
export const titleWidth = (row: number) => WIDTHS[row % WIDTHS.length];
