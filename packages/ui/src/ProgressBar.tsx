'use client';

import { Label, ProgressBar as RACProgressBar } from 'react-aria-components';
import type { LoadingProps, ProgressBarProps, SpinnerProps } from './ProgressBar.types';
import { cx } from './styles';

export type { LoadingProps, ProgressBarProps, SpinnerProps };

// Loading states are still: nothing spins. An indeterminate progressbar that is its words.
// Give a label when no visible text says what is loading.
export function Spinner({ label = 'Loading', className }: SpinnerProps) {
  return (
    <RACProgressBar isIndeterminate aria-label={label} className={cx('inline-block text-muted', className)}>
      {label}
    </RACProgressBar>
  );
}

// A loading message; it names the progress bar.
export function Loading({ msg = 'Loading…' }: LoadingProps) {
  return (
    <RACProgressBar isIndeterminate className="px-4 py-10 text-center text-muted">
      <Label>{msg}</Label>
    </RACProgressBar>
  );
}

// Determinate progress: "Counting supporters… 12 of 50".
export function ProgressBar({ label, value, max = 100, valueLabel, className }: ProgressBarProps) {
  return (
    <RACProgressBar value={value} maxValue={max} valueLabel={valueLabel} className={cx('flex flex-col gap-1.5', className)}>
      {({ percentage, valueText }) => (
        <>
          <span className="flex justify-between gap-3 text-small text-muted">
            <Label>{label}</Label>
            <span className="num">{valueText}</span>
          </span>
          <span className="block h-2 overflow-hidden rounded-full bg-surface-2">
            {/* v8 ignore next -- percentage is only undefined for an indeterminate bar, which this one never is */}
            <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${percentage ?? 0}%` }} />
          </span>
        </>
      )}
    </RACProgressBar>
  );
}
