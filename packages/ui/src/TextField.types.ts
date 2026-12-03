import type { ReactNode } from 'react';
import type { FieldTone } from './classes';

// TextField and SearchField props on every platform (TextField.tsx: React Aria,
// TextField.native.tsx: TextInput). The web adds React Aria's; types.check.ts proves
// the web props accept these.

export type FieldProps = {
  /** Visible caps label; give aria-label instead when there is none. */
  label?: ReactNode;
  description?: ReactNode;
  placeholder?: string;
  /** Width in characters, like <input size> (web only). */
  size?: number;
  /** Web only (Tailwind classes). */
  className?: string;
  inputClassName?: string;
};

export type TextFieldCommonProps = FieldProps & {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Enter / the keyboard's return key. */
  onSubmit?: (value: string) => void;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  autoFocus?: boolean;
  /** An autocomplete hint ("off", "email", ...). */
  autoComplete?: string;
  name?: string;
  'aria-label'?: string;
};

export type SearchFieldCommonProps = TextFieldCommonProps & {
  /** "navy": for the masthead. */
  tone?: FieldTone;
  /** The clear button (or Escape on the web) emptied it. */
  onClear?: () => void;
};
