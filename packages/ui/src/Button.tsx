'use client';

import {
  Button as RACButton,
  Link as RACLink,
  ToggleButton as RACToggleButton,
  type ButtonProps as RACButtonProps,
  type LinkProps as RACLinkProps,
  type ToggleButtonProps as RACToggleButtonProps,
} from 'react-aria-components';
import { buttonBase as base, buttonClass, buttonSize as size } from './classes';
import type { ButtonVariant, ToggleButtonVariant } from './Button.types';
import { withBase } from './styles';

// Buttons on React Aria: press events that work the same for mouse, touch and keyboard,
// and data-hovered / data-pressed / data-disabled / data-focus-visible for styling.
// Variants and their classes: classes.ts; shared props: Button.types.ts; native:
// Button.native.tsx.
export type { ButtonVariant, ToggleButtonVariant };
export { buttonClass };

export type ButtonProps = RACButtonProps & { variant?: ButtonVariant };

export function Button({ variant = 'secondary', className, ...props }: ButtonProps) {
  return <RACButton {...props} className={withBase(className, buttonClass(variant))} />;
}

// A link styled as a button. Internal hrefs go through the app's router; pass
// routerOptions={{ scroll: false }} to keep the scroll position.
export type LinkButtonProps = RACLinkProps & { variant?: ButtonVariant };

export function LinkButton({ variant = 'secondary', className, ...props }: LinkButtonProps) {
  return <RACLink {...props} className={withBase(className, buttonClass(variant))} />;
}

// An on/off button (aria-pressed).
//   button: secondary when off, accent-soft when on (a filter such as "Crossed party")
//   icon:   a borderless icon, accent when on
const toggleVariants: Record<ToggleButtonVariant, string> = {
  button: `${size} border-line-strong bg-surface text-ink data-hovered:bg-surface-2 data-selected:border-accent data-selected:bg-accent-soft data-selected:font-semibold data-selected:text-accent`,
  icon: 'min-h-8 min-w-8 border-transparent bg-transparent px-2 py-1 text-muted data-hovered:bg-surface-2 data-hovered:text-accent data-selected:text-accent',
};

export type ToggleButtonProps = RACToggleButtonProps & { variant?: ToggleButtonVariant };

export function ToggleButton({ variant = 'button', className, ...props }: ToggleButtonProps) {
  return <RACToggleButton {...props} className={withBase(className, `${base} ${toggleVariants[variant]}`)} />;
}
