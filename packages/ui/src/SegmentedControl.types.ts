import type { ReactNode } from 'react';

// SegmentedControl's props on every platform (SegmentedControl.tsx / .native.tsx).
export type SegmentedControlProps<K extends string> = {
  /** [key, label] pairs, in order. */
  options: [K, ReactNode][];
  value: K;
  onChange: (k: K) => void;
  /** Web only (Tailwind classes). */
  className?: string;
  /** Names the group (required: the options alone don't say what they choose). */
  'aria-label': string;
};
