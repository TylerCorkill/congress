import { cx } from './cx';
import { shareAt, sharePct, type ShareBarsProps, type ShareRow } from './ShareBars.types';

// Shares as bars, each with an optional reference tick: a party's share of each policy
// area against a line at half, or a state's share of its bills in an area against the
// whole Congress's. `scale` is the share a full-width bar stands for (1 = 100%; 0.2 lets
// small shares read). Values are fractions, 0 to 1. The numbers are text, so the bars
// themselves are hidden from screen readers, and a legend explains the tick in words.
// Square bars, no track, a hairline between rows. In a narrow box (under 36rem) the bar
// drops under its label.
export { sharePct };
export type { ShareBarsProps, ShareRow };

export function ShareBars({
  rows,
  color,
  lineNote,
  barLabel,
  scale = 1,
  labelWidth = '@xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_6rem]',
  className,
}: ShareBarsProps) {
  const marked = rows.some((r) => r.mark != null);
  return (
    <div className={cx('@container min-w-0', className)}>
      <ul className="m-0 list-none p-0">
        {rows.map((r) => {
          const width = shareAt(r.value, scale);
          return (
            <li key={r.key} className={cx('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 py-2.5 text-small [&+li]:border-t [&+li]:border-line', labelWidth)}>
              <span className="min-w-0 wrap-anywhere">{r.label}</span>
              <span aria-hidden="true" className="relative col-span-2 row-start-2 h-3.5 forced-color-adjust-none @xl:col-span-1 @xl:row-start-auto">
                {width > 0 && <span className="absolute inset-y-0 left-0 min-w-0.5" style={{ width: `${width}%`, background: color }} />}
                {r.mark != null && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${shareAt(r.mark, scale)}%` }} />}
              </span>
              <span className="num text-right text-muted">{r.text ?? <b className="font-bold text-ink">{sharePct(r.value)}</b>}</span>
            </li>
          );
        })}
      </ul>
      {marked && (
        <p className="m-0 flex flex-wrap items-center gap-x-5 gap-y-1 pt-2 text-caption text-muted">
          {barLabel && (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 flex-none forced-color-adjust-none" style={{ background: color }} />
              {barLabel}
            </span>
          )}
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-5.5 w-0.5 flex-none bg-ink forced-color-adjust-none" />
            {lineNote}
          </span>
        </p>
      )}
    </div>
  );
}
