import type { ReactNode } from 'react';

// DivergingBars props on every platform (DivergingBars.tsx: a table, .native.tsx: Views).
export type DivergingRow = { key: string; label: ReactNode; left: number; right: number };

export type DivergingBarsProps = {
  rows: DivergingRow[];
  /** Column heads: "Democrats", "Republicans". */
  leftLabel: ReactNode;
  rightLabel: ReactNode;
  middleLabel?: ReactNode;
  /** CSS colors for the bars: 'var(--c-D)' (native resolves the token). */
  leftColor: string;
  rightColor: string;
  /** Visually hidden table caption. */
  caption?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};

/** A bar's width as a share of the largest count on either side, in percent. A count above 0
 * is also at least 2 pixels wide (each drawing's min width), and 0 has no bar. */
export const barWidth = (n: number, max: number) => (n / max) * 100;

/** The largest count on either side (at least 1). */
export const barMax = (rows: DivergingRow[]) => Math.max(1, ...rows.map((r) => Math.max(r.left, r.right)));
