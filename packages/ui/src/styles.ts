import { composeRenderProps } from 'react-aria-components';
import { cx } from './cx';

// Class helpers and the class strings the React Aria components share (client only:
// this imports React Aria). Every class here is a theme utility from tokens.css;
// Tailwind finds them because the app @source-s this folder.

export { cx };

// Prepend base classes to a React Aria className, which may be a render-props function.
export const withBase = <T,>(className: string | ((v: T & { defaultClassName: string | undefined }) => string) | undefined, base: string) =>
  composeRenderProps(className, (c) => cx(base, c));

// Keyboard focus ring, on React Aria's data-focus-visible (not on mouse clicks).
// outline-solid is needed because outline-hidden sets the outline style variable to none.
export const focusRing =
  'outline-hidden data-focus-visible:outline-2 data-focus-visible:outline-offset-1 data-focus-visible:outline-solid data-focus-visible:outline-accent';

// Caps field label over an input or select.
export const fieldLabel = 'text-label text-muted uppercase';

// The box of a text input or select trigger. Inputs show the ring on any focus.
const fieldShape = 'min-h-10 min-w-0 rounded-control border px-2.5 py-1.5 font-sans text-control font-normal outline-hidden data-disabled:opacity-50';
export const fieldBox = `${fieldShape} border-line-strong bg-surface text-ink placeholder:text-muted`;
// The same box on the navy masthead (tone="navy").
export const fieldBoxNavy = `${fieldShape} border-navy-line bg-navy-field text-on-navy placeholder:text-on-navy-muted`;
export type FieldTone = 'default' | 'navy';
export const fieldBoxFor = (tone: FieldTone = 'default') => (tone === 'navy' ? fieldBoxNavy : fieldBox);
export const fieldLabelFor = (tone: FieldTone = 'default') => (tone === 'navy' ? 'text-label text-on-navy-muted uppercase' : fieldLabel);
export const inputFocus = 'data-focused:outline-2 data-focused:outline-offset-1 data-focused:outline-solid data-focused:outline-accent';

// Floating panels: select and combo box lists, tooltips.
export const popover = 'max-h-80 min-w-(--trigger-width) overflow-auto rounded-card border border-line bg-surface p-1 text-ink shadow-pop outline-hidden';
export const listItem =
  'flex cursor-pointer items-center gap-2 rounded-control px-2.5 py-1.5 text-control outline-hidden data-disabled:cursor-default data-disabled:text-muted data-focused:bg-surface-2 data-selected:font-semibold data-selected:text-accent';
