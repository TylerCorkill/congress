'use client';

import type { ReactNode } from 'react';
import { Checkbox as RACCheckbox, Switch as RACSwitch, type CheckboxProps as RACCheckboxProps, type SwitchProps as RACSwitchProps } from 'react-aria-components';
import { Check } from './icons';
import { withBase } from './styles';

const row = 'group flex cursor-pointer items-center gap-2 text-body text-ink data-disabled:cursor-default data-disabled:opacity-50';
// The ring goes on the box, not the whole row.
const ring =
  'group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-3 group-data-focus-visible:outline-solid group-data-focus-visible:outline-(color:--focus-ring,var(--accent))';

export type CheckboxProps = Omit<RACCheckboxProps, 'children'> & { children?: ReactNode };
export type SwitchProps = Omit<RACSwitchProps, 'children'> & { children?: ReactNode };

// A checkbox with its label. Space toggles.
export function Checkbox({ className, children, ...props }: CheckboxProps) {
  return (
    <RACCheckbox {...props} className={withBase(className, row)}>
      <span
        aria-hidden="true"
        className={`flex size-4.5 shrink-0 items-center justify-center rounded-tag border-2 border-line-strong bg-surface text-on-accent group-data-selected:border-accent group-data-selected:bg-accent group-data-indeterminate:border-accent group-data-indeterminate:bg-accent ${ring}`}
      >
        <Check className="hidden size-3.5 stroke-3 group-data-selected:block" />
        <span className="hidden h-0.5 w-2 bg-on-accent group-data-indeterminate:block" />
      </span>
      {children}
    </RACCheckbox>
  );
}

// An on/off setting that applies at once (e.g. "Show supporter counts"). Space toggles.
export function Switch({ className, children, ...props }: SwitchProps) {
  return (
    <RACSwitch {...props} className={withBase(className, row)}>
      <span
        aria-hidden="true"
        className={`flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-line-strong bg-surface-2 px-0.5 transition-colors group-data-selected:border-accent group-data-selected:bg-accent ${ring}`}
      >
        <span className="size-3 rounded-full bg-muted transition-transform group-data-selected:translate-x-4 group-data-selected:bg-on-accent" />
      </span>
      {children}
    </RACSwitch>
  );
}
