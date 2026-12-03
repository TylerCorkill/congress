import type { ReactNode } from 'react';

// Checkbox and Switch props on every platform (Checkbox.tsx: React Aria,
// Checkbox.native.tsx: Pressable). The web adds React Aria's.
export type ToggleCommonProps = {
  isSelected?: boolean;
  defaultSelected?: boolean;
  onChange?: (isSelected: boolean) => void;
  isDisabled?: boolean;
  /** The label, beside the box. */
  children?: ReactNode;
  /** The accessible name when there is no visible label. */
  'aria-label'?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};

export type CheckboxCommonProps = ToggleCommonProps & {
  /** Some but not all (a "select all" box). */
  isIndeterminate?: boolean;
};

export type SwitchCommonProps = ToggleCommonProps;
