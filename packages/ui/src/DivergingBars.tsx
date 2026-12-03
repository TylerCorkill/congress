import type { ReactNode } from 'react';
import { cx } from './cx';

// Two counts per row, back to back: the left one grows leftward from the middle column,
// the right one rightward (bills by policy area, Democrats against Republicans). A real
// table, so screen readers read each row's label and both numbers. Bars share one scale
// (the largest count on either side). On narrow screens the table scrolls in its box.
export type DivergingRow = { key: string; label: ReactNode; left: number; right: number };

export function DivergingBars({
  rows,
  leftLabel,
  rightLabel,
  middleLabel = '',
  leftColor,
  rightColor,
  caption,
  className,
}: {
  rows: DivergingRow[];
  /** Column heads: "Democrats", "Republicans". */
  leftLabel: ReactNode;
  rightLabel: ReactNode;
  middleLabel?: ReactNode;
  /** CSS colors for the bars: 'var(--c-D)'. */
  leftColor: string;
  rightColor: string;
  /** Visually hidden table caption. */
  caption?: string;
  className?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.left, r.right)));
  const head = 'pb-2 text-label tracking-caps text-muted uppercase';
  const w = (n: number) => `${n ? Math.max(0.8, (n / max) * 100) : 0}%`;
  return (
    // A focusable region, so keyboard users can scroll it when it overflows.
    <div
      role="region"
      aria-label={caption || 'Chart'}
      tabIndex={0}
      className={cx('max-w-full overflow-x-auto rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', className)}
    >
      <table className="w-full min-w-[540px] border-collapse text-control">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            <th scope="col" className={cx(head, 'w-[38%] text-right')}>
              {leftLabel}
            </th>
            <th scope="col" className={cx(head, 'px-3 text-center')}>
              {middleLabel}
            </th>
            <th scope="col" className={cx(head, 'w-[38%] text-left')}>
              {rightLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="py-1">
                <span className="flex items-center justify-end gap-2">
                  <span className="num text-muted">{r.left.toLocaleString()}</span>
                  <span className="flex h-3.5 flex-[0_1_calc(100%-3.5rem)] justify-end">
                    <span className="h-full rounded-l-[2px]" style={{ width: w(r.left), background: leftColor }} />
                  </span>
                </span>
              </td>
              <th scope="row" className="px-3 py-1 text-center font-normal">
                {r.label}
              </th>
              <td className="py-1">
                <span className="flex items-center gap-2">
                  <span className="flex h-3.5 flex-[0_1_calc(100%-3.5rem)]">
                    <span className="h-full rounded-r-[2px]" style={{ width: w(r.right), background: rightColor }} />
                  </span>
                  <span className="num text-muted">{r.right.toLocaleString()}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
