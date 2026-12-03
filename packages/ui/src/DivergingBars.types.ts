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

/** A bar's width as a share of the largest count on either side (a sliver for any non-zero). */
export const barWidth = (n: number, max: number) => (n ? Math.max(0.8, (n / max) * 100) : 0);
