import type { ReactNode } from 'react';

// RadioGroup's props on every platform (RadioGroup.tsx / .native.tsx): a visible
// label and two to six options.
export type RadioGroupProps<K extends string> = {
  /** Always visible, above the options; names the group. */
  label: string;
  /** Two to six [key, label] pairs, in order. '' is a valid key. Counts go in the label: "All 431". */
  options: [K, ReactNode][];
  value: K;
  onChange: (k: K) => void;
  /** Web only (Tailwind classes). */
  className?: string;
};
