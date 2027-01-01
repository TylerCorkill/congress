'use client';

import {
  Button as RACButton,
  Link as RACLink,
  type ButtonProps as RACButtonProps,
  type LinkProps as RACLinkProps,
} from 'react-aria-components';
import { buttonClass } from './classes';
import type { ButtonVariant } from './Button.types';
import { withBase } from './styles';

// Buttons on React Aria: press events that work the same for mouse, touch and keyboard,
// and data-hovered / data-pressed / data-disabled / data-focus-visible for styling.
// Variants and their classes: classes.ts; shared props: Button.types.ts; native:
// Button.native.tsx.
export type { ButtonVariant };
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
