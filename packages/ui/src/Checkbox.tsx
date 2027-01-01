'use client';

import type { ReactNode } from 'react';
import { Checkbox as RACCheckbox, Switch as RACSwitch, type CheckboxProps as RACCheckboxProps, type SwitchProps as RACSwitchProps } from 'react-aria-components';
import { Check } from './icons';
import { cx, withBase } from './styles';

// At least 44px both ways, so a box with only an aria-label is still a target.
const row = 'group flex min-h-11 min-w-11 cursor-pointer items-center gap-2 text-body text-ink data-disabled:cursor-default data-disabled:text-muted';
// The ring goes on the box, not the whole row.
const ring =
  'group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-3 group-data-focus-visible:outline-solid group-data-focus-visible:outline-(color:--focus-ring,var(--accent))';
// Disabled: a dashed outline and no fill; the mark, in muted, still shows the state.
const disabled = 'border-dashed border-line-strong text-muted';

export type CheckboxProps = Omit<RACCheckboxProps, 'children'> & { children?: ReactNode };
export type SwitchProps = Omit<RACSwitchProps, 'children'> & { children?: ReactNode };

// A checkbox with its label. Space toggles.
export function Checkbox({ className, children, ...props }: CheckboxProps) {
  return (
    <RACCheckbox {...props} className={withBase(className, row)}>
      {({ isSelected, isIndeterminate, isDisabled }) => (
        <>
          <span
            aria-hidden="true"
            className={cx(
              'flex size-4.5 shrink-0 items-center justify-center border forced-color-adjust-none',
              isDisabled ? disabled : isSelected || isIndeterminate ? 'border-accent bg-accent text-on-button' : 'border-line-strong bg-surface',
              ring,
            )}
          >
            {isIndeterminate ? <span className="h-0.5 w-2 bg-current" /> : isSelected ? <Check className="size-3.5 stroke-3" /> : null}
          </span>
          {children}
        </>
      )}
    </RACCheckbox>
  );
}

// An on/off setting that applies at once (e.g. "Show supporter counts"). Space toggles. On is
// the thumb on the right and a filled track; nothing slides.
export function Switch({ className, children, ...props }: SwitchProps) {
  return (
    <RACSwitch {...props} className={withBase(className, row)}>
      {({ isSelected, isDisabled }) => (
        <>
          <span
            aria-hidden="true"
            className={cx('flex h-5 w-9 shrink-0 items-center border px-0.5 forced-color-adjust-none', isDisabled ? disabled : isSelected ? 'border-accent bg-accent' : 'border-line-strong bg-surface', ring)}
          >
            <span className={cx('size-3.5', isDisabled ? 'bg-muted' : isSelected ? 'bg-on-button' : 'bg-line-strong', isSelected && 'translate-x-4')} />
          </span>
          {children}
        </>
      )}
    </RACSwitch>
  );
}
