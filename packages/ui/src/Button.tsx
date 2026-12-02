'use client';

import {
  Button as RACButton,
  Link as RACLink,
  ToggleButton as RACToggleButton,
  type ButtonProps as RACButtonProps,
  type LinkProps as RACLinkProps,
  type ToggleButtonProps as RACToggleButtonProps,
} from 'react-aria-components';
import { focusRing, withBase } from './styles';

// Buttons on React Aria: press events that work the same for mouse, touch and keyboard,
// and data-hovered / data-pressed / data-disabled / data-focus-visible for styling.
//   secondary: the default action (surface, strong border)
//   primary:   the one main action in a view (accent fill)
//   quiet:     a borderless inline action ("Hide chart"), muted until hovered
export type ButtonVariant = 'secondary' | 'primary' | 'quiet';

const base = `inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control border font-sans text-control font-medium whitespace-nowrap no-underline data-disabled:cursor-default data-disabled:opacity-50 data-hovered:no-underline ${focusRing}`;
const size = 'min-h-10 px-control-x py-control-y';

const variants: Record<ButtonVariant, string> = {
  secondary: `${size} border-line-strong bg-surface text-ink data-hovered:bg-surface-2 data-pressed:bg-surface-2`,
  primary: `${size} border-accent bg-accent text-on-accent data-hovered:brightness-110 data-pressed:brightness-95`,
  quiet: 'min-h-8 border-transparent bg-transparent px-2 py-1 text-muted data-hovered:bg-surface-2 data-hovered:text-accent',
};

export const buttonClass = (variant: ButtonVariant = 'secondary') => `${base} ${variants[variant]}`;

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
export type ToggleButtonVariant = 'button' | 'icon';

const toggleVariants: Record<ToggleButtonVariant, string> = {
  button: `${size} border-line-strong bg-surface text-ink data-hovered:bg-surface-2 data-selected:border-accent data-selected:bg-accent-soft data-selected:font-semibold data-selected:text-accent`,
  icon: 'min-h-8 min-w-8 border-transparent bg-transparent px-2 py-1 text-muted data-hovered:bg-surface-2 data-hovered:text-accent data-selected:text-accent',
};

export type ToggleButtonProps = RACToggleButtonProps & { variant?: ToggleButtonVariant };

export function ToggleButton({ variant = 'button', className, ...props }: ToggleButtonProps) {
  return <RACToggleButton {...props} className={withBase(className, `${base} ${toggleVariants[variant]}`)} />;
}
