import type { CSSProperties } from 'react';
import { DONE, isDone, stepNote, type ProgressStep, type ProgressStepsProps } from './ProgressSteps.types';
import { cx } from './cx';

export type { ProgressStep, ProgressStepsProps };

// The stages a bill goes through: one under another on a phone, in a row from 700px, each
// marked by a bar. Words say the same as the bar. Presentational: no React Aria, no hooks.
export function ProgressSteps({ steps, 'aria-label': label = 'Progress', className }: ProgressStepsProps) {
  if (!steps.length) return null;
  return (
    <ol
      aria-label={label}
      className={cx('m-0 grid min-w-0 list-none gap-0.75 p-0 tablet:grid-cols-(--steps)', className)}
      style={{ '--steps': `repeat(${steps.length}, minmax(0, 1fr))` } as CSSProperties}
    >
      {steps.map((step, i) => {
        const marked = step.done || step.halted;
        return (
          <li
            key={i}
            className={cx(
              'flex min-w-0 justify-between gap-4 border-l-5 py-3 pl-3 wrap-anywhere tablet:flex-col tablet:justify-start tablet:gap-0 tablet:border-t-5 tablet:border-l-0 tablet:pb-0 tablet:pl-0',
              marked ? 'border-ink' : 'border-line',
            )}
          >
            <span className={cx(marked && 'font-bold')}>
              {step.label}
              {isDone(step) && <span className="sr-only">, {DONE}</span>}
            </span>
            <span className="text-muted max-tablet:text-right">{stepNote(step)}</span>
          </li>
        );
      })}
    </ol>
  );
}
