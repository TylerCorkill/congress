'use client';

import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import type { SegmentedControlProps } from './SegmentedControl.types';
import { cx, focusRingInset } from './styles';

export type { SegmentedControlProps };

// One choice out of a few, side by side (cosponsor filter, vote filter, chart split).
// React Aria ToggleButtonGroup in single selection: Tab moves into the group, the arrow
// keys move between options, Space or Enter picks one. One option is always selected.
export function SegmentedControl<K extends string>({
  options,
  value,
  onChange,
  className,
  'aria-label': ariaLabel,
}: SegmentedControlProps<K>) {
  return (
    <ToggleButtonGroup
      aria-label={ariaLabel}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [k] = keys;
        if (k != null) onChange(String(k) as K);
      }}
      className={cx('inline-flex max-w-full overflow-x-auto overflow-y-hidden border border-line-strong', className)}
    >
      {options.map(([k, text]) => (
        <ToggleButton
          key={k}
          id={k}
          className={`min-h-11 cursor-pointer border-0 border-b-3 border-l border-line-strong border-b-transparent bg-surface px-3 py-1.5 font-sans text-control font-normal whitespace-nowrap text-ink underline-offset-4 first:border-l-0 data-hovered:underline data-selected:border-b-accent data-selected:font-bold max-md:px-2 ${focusRingInset}`}
        >
          {text}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
