import type { ReactNode } from 'react';
import type { FieldTone } from './classes';

// Select and ComboBox props on every platform (Select.tsx: React Aria popovers,
// Select.native.tsx: a bottom-sheet picker).

/** An option; '' is a valid id (an "All" value in URLs). */
export type Option<K extends string> = {
  id: K;
  label: string;
  disabled?: boolean;
  /** The open list's row: data-testid on the web, testID on native. */
  testID?: string;
};

export type { FieldTone };

export type PickerProps<K extends string> = {
  /** Visible label; give aria-label instead when there is none. */
  label?: ReactNode;
  'aria-label'?: string;
  options: Option<K>[];
  /** The selected id; null shows the placeholder. */
  value: K | null;
  onChange: (k: K) => void;
  placeholder?: string;
  isDisabled?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
  /** "navy": for the masthead (dark field on the navy bar). */
  tone?: FieldTone;
};
