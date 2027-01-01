import { rowBox, rowColumns } from './RecordList.types';
import { titleWidth, type LoadingRowsProps } from './LoadingRows.types';
import { cx } from './cx';

export type { LoadingRowsProps };

// Still placeholder rows in the shape of a record list (number, title and meta line, date),
// with the label under them. Nothing moves. Presentational: no React Aria, no hooks.
export function LoadingRows({ rows = 4, label, silent, className }: LoadingRowsProps) {
  return (
    <div className={cx('min-w-0', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className={cx(rowBox, rowColumns)}>
          <span className="block h-4 w-14 bg-line" />
          <span className="flex min-w-0 flex-col gap-3">
            <span className="block h-4 bg-line" style={{ width: `${titleWidth(i)}%` }} />
            <span className="block h-3 bg-line" style={{ width: `${titleWidth(i) / 2}%` }} />
          </span>
          <span className="block h-4 w-18 bg-line" />
        </div>
      ))}
      <p role={silent ? undefined : 'status'} className={cx('m-0 text-body text-muted', rows > 0 && 'mt-4')}>
        {label}
      </p>
    </div>
  );
}
