// The class strings the web components share. Plain strings with no React Aria import, so
// the presentational components and the shared *.types.ts files can use them (styles.ts
// re-exports them with the React Aria helpers). Every class here is a theme utility from
// tokens.css; Tailwind finds them because the app @source-s this folder.

// Keyboard focus ring, on React Aria's data-focus-visible (not on mouse clicks): 3px, 3px
// away. outline-solid is needed because outline-hidden sets the outline style variable to none.
// The colour is accent unless an ancestor sets --focus-ring (a dark band, say).
export const focusRing =
  'outline-hidden data-focus-visible:outline-3 data-focus-visible:outline-offset-3 data-focus-visible:outline-solid data-focus-visible:outline-(color:--focus-ring,var(--accent))';
// The same ring inside the box, for a control whose container would clip it (a scroll row).
export const focusRingInset =
  'outline-hidden data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-solid data-focus-visible:outline-(color:--focus-ring,var(--accent))';
// The ring of a navy-toned field, which sits on the masthead (accent doesn't show there),
// inside the box.
export const focusRingNavy =
  'outline-hidden data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-solid data-focus-visible:outline-on-masthead';

// The label over an input or select, in the caller's own capitalization.
export const fieldLabel = 'text-body-strong text-ink';

// The box of a text input or select trigger: square, 48px. Disabled: a dashed outline and
// muted text. Inputs show the ring on any focus.
const fieldShape =
  'min-h-12 min-w-0 rounded-none border px-3 py-1.5 font-sans text-body outline-hidden data-disabled:cursor-default data-disabled:border-dashed';
export const fieldBox = `${fieldShape} border-line-strong bg-surface text-ink placeholder:text-muted data-disabled:text-muted`;
// The same box on the navy masthead (tone="navy").
export const fieldBoxNavy = `${fieldShape} border-navy-line bg-navy-field text-on-navy placeholder:text-on-navy-muted data-disabled:text-on-navy-muted`;
export type FieldTone = 'default' | 'navy';
export const fieldBoxFor = (tone: FieldTone = 'default') => (tone === 'navy' ? fieldBoxNavy : fieldBox);
export const fieldLabelFor = (tone: FieldTone = 'default') => (tone === 'navy' ? 'text-body-strong text-on-navy-muted' : fieldLabel);
export const inputFocus =
  'data-focused:outline-3 data-focused:outline-offset-3 data-focused:outline-solid data-focused:outline-(color:--focus-ring,var(--accent))';
export const inputFocusNavy = 'data-focused:outline-3 data-focused:-outline-offset-3 data-focused:outline-solid data-focused:outline-on-masthead';
export const focusRingFor = (tone: FieldTone = 'default') => (tone === 'navy' ? focusRingNavy : focusRing);
export const inputFocusFor = (tone: FieldTone = 'default') => (tone === 'navy' ? inputFocusNavy : inputFocus);

// The list of a Select or ComboBox. Options are at least 44px; the selected one is bold with
// an accent bar on its left edge, the one under the keyboard or pointer has an inset outline.
export const popover = 'max-h-80 min-w-(--trigger-width) overflow-auto rounded-none border border-line-strong bg-surface text-ink outline-hidden';
export const listItem =
  'flex min-h-11 cursor-pointer items-center px-3 py-2 text-body outline-hidden data-disabled:cursor-default data-disabled:text-muted data-focused:outline-3 data-focused:-outline-offset-3 data-focused:outline-solid data-focused:outline-accent data-selected:font-bold data-selected:shadow-[inset_3px_0_0_var(--accent)]';

// Buttons (Button, LinkButton, ToggleButton, Pagination's current page): square, at least
// 44px, a 17px bold label.
//   secondary: the default action (surface, strong outline), underlined on hover or press
//   primary:   the one main action in a view (button fill)
//   quiet:     an inline action ("Hide chart"): underlined accent text
// Disabled: a dashed outline and muted text with no fill (quiet: muted text only).
export type ButtonVariant = 'secondary' | 'primary' | 'quiet';

export const buttonBase = `inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-none border font-sans text-body-strong whitespace-nowrap data-disabled:cursor-default data-disabled:text-muted data-disabled:no-underline ${focusRing}`;
export const buttonSize = 'min-h-11 px-6 py-3';

/** The disabled look of an outlined or filled button. */
export const buttonDisabled = 'data-disabled:border-dashed data-disabled:border-line-strong data-disabled:bg-transparent';
/** The secondary colours, shared with the ToggleButton. */
export const buttonOutlined = `${buttonSize} ${buttonDisabled} border-line-strong bg-surface text-ink no-underline underline-offset-4 data-hovered:underline data-pressed:underline`;
/** The quiet look, shared with the icon ToggleButton. */
export const buttonText =
  'min-h-11 min-w-11 border-transparent bg-transparent px-2 py-1 text-accent underline underline-offset-4 data-hovered:decoration-2 data-pressed:decoration-2 data-disabled:border-transparent';

const buttonVariants: Record<ButtonVariant, string> = {
  secondary: buttonOutlined,
  primary: `${buttonSize} ${buttonDisabled} border-button bg-button text-on-button no-underline data-hovered:border-button-hover data-hovered:bg-button-hover data-pressed:border-button-hover data-pressed:bg-button-hover`,
  quiet: buttonText,
};

/** The web classes of a button variant (for a button-looking element that isn't a Button). */
export const buttonClass = (variant: ButtonVariant = 'secondary') => `${buttonBase} ${buttonVariants[variant]}`;

/** The web classes of a Card. */
export const cardClass = 'rounded-card border border-line bg-surface shadow-card';
