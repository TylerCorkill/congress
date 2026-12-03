import type { ReactNode } from 'react';

// ShareBars props on every platform (ShareBars.tsx / ShareBars.native.tsx).
export type ShareRow = {
  key: string;
  label: ReactNode;
  value: number;
  /** The reference share for this row; omit for none. */
  mark?: number;
  /** Shown at the end of the row; defaults to the value as a percentage. */
  text?: ReactNode;
};

export const sharePct = (f: number) => `${Math.round(f * 100)}%`;

/** Where a share sits on a bar scaled to `scale`, in percent of its width. */
export const shareAt = (f: number, scale: number) => Math.min(100, (Math.max(0, f) / scale) * 100);

export type ShareBarsProps = {
  rows: ShareRow[];
  /** CSS color for the bars ('var(--c-D)'; native resolves the token). */
  color: string;
  /** The share a full-width bar stands for (1 = 100%). */
  scale?: number;
  /** Web only: the grid columns at desktop width (label, bar, number). */
  labelWidth?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};
