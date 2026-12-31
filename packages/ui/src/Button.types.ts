import type { ReactNode } from 'react';
import type { ButtonVariant } from './classes';
import type { NavigateOptions } from './router';

// Props every platform's Button, LinkButton and ToggleButton take (Button.tsx: React Aria,
// Button.native.tsx: Pressable). Each platform adds its own (React Aria's on the web,
// `style` on native); types.check.ts proves the web props accept these.

export type { ButtonVariant };

/** button: secondary shape, accent outline and bar when on (a filter) · icon: the quiet look, a bar when on. */
export type ToggleButtonVariant = 'button' | 'icon';

type Common = {
  children?: ReactNode;
  isDisabled?: boolean;
  /** The accessible name when the content doesn't say it (an icon). */
  'aria-label'?: string;
  /** Web only (Tailwind classes); native ignores it. */
  className?: string;
};

export type ButtonCommonProps = Common & {
  variant?: ButtonVariant;
  /** A button that shows and hides something: whether it is showing. */
  'aria-expanded'?: boolean;
  onPress?: () => void;
};

export type LinkButtonCommonProps = Common & {
  variant?: ButtonVariant;
  /** An app path (through the app's router) or an external URL (the browser). None: disabled. */
  href?: string;
  /** { scroll: false } keeps the scroll position (filters, paging). */
  routerOptions?: NavigateOptions;
  /** "_blank" for external links on the web. */
  target?: string;
  rel?: string;
};

export type ToggleButtonCommonProps = Common & {
  variant?: ToggleButtonVariant;
  isSelected?: boolean;
  defaultSelected?: boolean;
  onChange?: (isSelected: boolean) => void;
};
