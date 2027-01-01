'use client';

import { Label, Radio, RadioGroup as RACRadioGroup } from 'react-aria-components';
import type { RadioGroupProps } from './RadioGroup.types';
import { cx } from './cx';

export type { RadioGroupProps };

// The focus ring goes around the circle, not the whole option (the input is visually hidden).
const circle =
  'flex size-4.5 shrink-0 items-center justify-center rounded-full forced-color-adjust-none border border-line-strong bg-surface group-data-selected:border-2 group-data-selected:border-accent group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-3 group-data-focus-visible:outline-solid group-data-focus-visible:outline-(color:--focus-ring,var(--accent))';

// A labelled row of radio buttons that narrows a list (the vote filter). Choosing one
// applies at once. React Aria RadioGroup: Tab enters at the selected option, the arrow
// keys move and select.
export function RadioGroup<K extends string>({ label, options, value, onChange, className }: RadioGroupProps<K>) {
  return (
    <RACRadioGroup value={value} onChange={(k) => onChange(k as K)} orientation="horizontal" className={cx('flex min-w-0 flex-col', className)}>
      <Label className="text-body-strong">{label}</Label>
      <div className="flex flex-wrap gap-x-6">
        {options.map(([k, text]) => (
          <Radio key={k} value={k} className="group flex min-h-12 min-w-0 cursor-pointer items-center gap-2 text-body">
            <span aria-hidden="true" className={circle}>
              <span className="size-2.5 rounded-full group-data-selected:bg-accent" />
            </span>
            <span>{text}</span>
          </Radio>
        ))}
      </div>
    </RACRadioGroup>
  );
}
