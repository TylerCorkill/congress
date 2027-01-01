import { cx } from './cx';
import { barMax, barWidth, type DivergingBarsProps, type DivergingRow } from './DivergingBars.types';

// Two counts per row, back to back: the left one grows leftward from the middle column,
// the right one rightward (bills by policy area, Democrats against Republicans). A real
// table, so screen readers read each row's label and both numbers (the roles are spelled
// out, since a table laid out as a grid loses them in some browsers). Bars share one scale
// (the largest count on either side). Square bars, a hairline between rows. In a narrow box
// (under 36rem) the label sits over the two bars, which then meet in the middle.
export type { DivergingBarsProps, DivergingRow };

const stacked = '@max-xl:grid @max-xl:grid-cols-2 @max-xl:gap-x-1';
const head = 'pb-2 align-bottom font-bold';

export function DivergingBars({ rows, leftLabel, rightLabel, middleLabel = '', leftColor, rightColor, caption, className }: DivergingBarsProps) {
  const max = barMax(rows);
  // every count gets the room of the longest one, so all the bars share a scale
  const room = { width: `${max.toLocaleString('en-US').length}ch` };
  const bar = (n: number, color: string) => n > 0 && <span className="h-full min-w-0.5" style={{ width: `${barWidth(n, max)}%`, background: color }} />;
  const count = (n: number, side: string) => (
    <span className={cx('flex-none text-muted', side)} style={room}>
      {n.toLocaleString('en-US')}
    </span>
  );
  return (
    <div className={cx('@container min-w-0', className)}>
      <table role="table" className="num w-full border-collapse text-small @max-xl:block">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead role="rowgroup" className="@max-xl:block">
          {/* stacked, the two names wrap onto two lines rather than break at large text */}
          <tr role="row" className="@max-xl:flex @max-xl:flex-wrap @max-xl:justify-between @max-xl:gap-x-3">
            <th role="columnheader" scope="col" className={cx(head, 'w-[38%] text-right @max-xl:w-auto @max-xl:text-left')}>
              {leftLabel}
            </th>
            <th role="columnheader" scope="col" className={cx(head, 'px-3 text-center @max-xl:sr-only')}>
              {middleLabel}
            </th>
            <th role="columnheader" scope="col" className={cx(head, 'w-[38%] text-left @max-xl:w-auto @max-xl:text-right')}>
              {rightLabel}
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="@max-xl:block">
          {rows.map((r) => (
            <tr role="row" key={r.key} className={cx('border-t border-line', stacked, '@max-xl:py-2')}>
              <td role="cell" className="py-2.5 @max-xl:p-0">
                <span className="flex items-center gap-2">
                  {count(r.left, 'text-right')}
                  <span className="flex h-3.5 min-w-0 flex-1 justify-end forced-color-adjust-none">{bar(r.left, leftColor)}</span>
                </span>
              </td>
              <th role="rowheader" scope="row" className="px-3 py-2.5 text-center font-normal wrap-anywhere @max-xl:order-first @max-xl:col-span-2 @max-xl:px-0 @max-xl:pt-0 @max-xl:pb-1">
                {r.label}
              </th>
              <td role="cell" className="py-2.5 @max-xl:p-0">
                <span className="flex items-center gap-2">
                  <span className="flex h-3.5 min-w-0 flex-1 forced-color-adjust-none">{bar(r.right, rightColor)}</span>
                  {count(r.right, 'text-left')}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
