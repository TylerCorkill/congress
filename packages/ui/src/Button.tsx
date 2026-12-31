'use client';

import {
  Button as RACButton,
  Link as RACLink,
  ToggleButton as RACToggleButton,
  type ButtonProps as RACButtonProps,
  type LinkProps as RACLinkProps,
  type ToggleButtonProps as RACToggleButtonProps,
} from 'react-aria-components';
import { buttonBase as base, buttonClass, buttonOutlined, buttonText } from './classes';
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

// An on/off button (aria-pressed). Selected is bold with a 3px accent bar along the bottom.
//   button: secondary shape, with an accent outline when on (a filter such as "Crossed party")
//   icon:   the quiet look, no outline
const bar = 'font-normal data-selected:font-bold data-selected:shadow-[inset_0_-3px_0_var(--accent)] data-disabled:shadow-none';
const toggleVariants: Record<ToggleButtonVariant, string> = {
  button: `${buttonOutlined} ${bar} data-selected:border-accent data-disabled:data-selected:border-line-strong data-disabled:data-selected:shadow-none`,
  icon: `${buttonText} ${bar} data-disabled:data-selected:shadow-none`,
};

export type ToggleButtonProps = RACToggleButtonProps & { variant?: ToggleButtonVariant };

export function ToggleButton({ variant = 'button', className, ...props }: ToggleButtonProps) {
  return <RACToggleButton {...props} className={withBase(className, `${base} ${toggleVariants[variant]}`)} />;
}
