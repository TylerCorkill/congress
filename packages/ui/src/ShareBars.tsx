import type { ReactNode } from 'react';
import { cx } from './cx';

// Shares as bars, each with an optional reference tick: a party's share of each policy
// area against a 50% line, or a state's share of its bills in an area against the
// national share. `scale` is the share a full-width bar stands for (1 = 100%; 0.2 lets
// small shares read). Values are fractions, 0 to 1. The numbers are text, so the bars
// themselves are hidden from screen readers.
export type ShareRow = {
  key: string;
  label: ReactNode;
  value: number;
  /** The reference share for this row; omit for none. */
  mark?: number;
  /** Shown at the end of the row; defaults to the value as a percentage. */
  text?: ReactNode;
};

export const sharePct = (f: number) => `${Math.round(f * 100)}%`;

export function ShareBars({
  rows,
  color,
  scale = 1,
  labelWidth = 'md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_6rem]',
  className,
}: {
  rows: ShareRow[];
  /** CSS color for the bars. */
  color: string;
  scale?: number;
  /** The grid columns at desktop width (label, bar, number). */
  labelWidth?: string;
  className?: string;
}) {
  const at = (f: number) => `${Math.min(100, (Math.max(0, f) / scale) * 100)}%`;
  return (
    <ul className={cx('m-0 flex list-none flex-col gap-2 p-0', className)}>
      {rows.map((r) => (
        <li key={r.key} className={cx('grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3.5 gap-y-1 text-control', labelWidth)}>
          <span className="min-w-0">{r.label}</span>
          <span aria-hidden="true" className="relative col-span-2 row-start-2 h-3.5 rounded-[2px] bg-surface-2 md:col-span-1 md:row-start-auto">
            <span className="absolute inset-y-0 left-0 rounded-[2px]" style={{ width: at(r.value), background: color }} />
            {r.mark != null && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink" style={{ left: at(r.mark) }} />}
          </span>
          <span className="num text-right text-muted">{r.text ?? <b className="font-semibold text-ink">{sharePct(r.value)}</b>}</span>
        </li>
      ))}
    </ul>
  );
}
