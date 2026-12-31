// The class strings the web components share. Plain strings with no React Aria import, so
// the presentational components and the shared *.types.ts files can use them (styles.ts
// re-exports them with the React Aria helpers). Every class here is a theme utility from
// tokens.css; Tailwind finds them because the app @source-s this folder.

// Keyboard focus ring, on React Aria's data-focus-visible (not on mouse clicks).
// outline-solid is needed because outline-hidden sets the outline style variable to none.
export const focusRing =
  'outline-hidden data-focus-visible:outline-2 data-focus-visible:outline-offset-1 data-focus-visible:outline-solid data-focus-visible:outline-accent';
// The ring of a navy-toned field, which sits on the masthead (accent doesn't show there).
export const focusRingNavy =
  'outline-hidden data-focus-visible:outline-2 data-focus-visible:outline-offset-1 data-focus-visible:outline-solid data-focus-visible:outline-on-masthead';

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
export const inputFocusNavy = 'data-focused:outline-2 data-focused:outline-offset-1 data-focused:outline-solid data-focused:outline-on-masthead';
export const focusRingFor = (tone: FieldTone = 'default') => (tone === 'navy' ? focusRingNavy : focusRing);
export const inputFocusFor = (tone: FieldTone = 'default') => (tone === 'navy' ? inputFocusNavy : inputFocus);

// Floating panels: select and combo box lists, tooltips.
export const popover = 'max-h-80 min-w-(--trigger-width) overflow-auto rounded-card border border-line bg-surface p-1 text-ink shadow-pop outline-hidden';
export const listItem =
  'flex cursor-pointer items-center gap-2 rounded-control px-2.5 py-1.5 text-control outline-hidden data-disabled:cursor-default data-disabled:text-muted data-focused:bg-surface-2 data-selected:font-semibold data-selected:text-accent';

// Buttons (Button, LinkButton, ToggleButton, Pagination's current page).
//   secondary: the default action (surface, strong border)
//   primary:   the one main action in a view (accent fill)
//   quiet:     a borderless inline action ("Hide chart"), muted until hovered
export type ButtonVariant = 'secondary' | 'primary' | 'quiet';

export const buttonBase = `inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control border font-sans text-control font-medium whitespace-nowrap no-underline data-disabled:cursor-default data-disabled:opacity-50 data-hovered:no-underline ${focusRing}`;
export const buttonSize = 'min-h-10 px-control-x py-control-y';

const buttonVariants: Record<ButtonVariant, string> = {
  secondary: `${buttonSize} border-line-strong bg-surface text-ink data-hovered:bg-surface-2 data-pressed:bg-surface-2`,
  primary: `${buttonSize} border-accent bg-accent text-on-accent data-hovered:brightness-110 data-pressed:brightness-95`,
  quiet: 'min-h-8 border-transparent bg-transparent px-2 py-1 text-muted data-hovered:bg-surface-2 data-hovered:text-accent',
};

/** The web classes of a button variant (for a button-looking element that isn't a Button). */
export const buttonClass = (variant: ButtonVariant = 'secondary') => `${buttonBase} ${buttonVariants[variant]}`;

/** The web classes of a Card. */
export const cardClass = 'rounded-card border border-line bg-surface shadow-card';
