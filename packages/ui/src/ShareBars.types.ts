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
  /** CSS color for the bars ('var(--c-D)'; native resolves the token). A party's color only for a party's share. */
  color: string;
  /** What the line across a bar stands for ("The line marks half."): under it, with a tick, when a row has a mark. */
  lineNote: string;
  /** What the bars stand for, beside a square of their color ("Oregon"), when the line compares them with others. */
  barLabel?: string;
  /** The share a full-width bar stands for (1 = 100%). */
  scale?: number;
  /** Web only: the grid columns once the list is wide enough (label, bar, number). */
  labelWidth?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};
