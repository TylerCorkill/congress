'use client';

import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import type { SegmentedControlProps } from './SegmentedControl.types';
import { cx, focusRing } from './styles';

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
      className={cx('inline-flex max-w-full overflow-x-auto overflow-y-hidden rounded-control border border-line-strong', className)}
    >
      {options.map(([k, text]) => (
        <ToggleButton
          key={k}
          id={k}
          className={`cursor-pointer border-0 border-l border-line-strong bg-surface px-3 py-1.5 font-sans max-md:min-h-11 max-md:px-2 text-control font-normal whitespace-nowrap text-ink first:border-l-0 data-hovered:bg-surface-2 data-selected:bg-accent-soft data-selected:font-semibold data-selected:text-accent ${focusRing} data-focus-visible:-outline-offset-2`}
        >
          {text}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
