import { titleWidth, type LoadingRowsProps } from './LoadingRows.types';
import { cx } from './cx';

export type { LoadingRowsProps };

// Still placeholder rows in the shape of a record list (number, title and meta line, date),
// with the label under them. Nothing moves. Presentational: no React Aria, no hooks.
export function LoadingRows({ rows = 4, label, className }: LoadingRowsProps) {
  return (
    <div className={cx('min-w-0', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="grid grid-cols-1 gap-x-5 gap-y-1 border-t border-line py-4 tablet:grid-cols-[128px_minmax(0,1fr)_130px] desktop:grid-cols-[150px_minmax(0,1fr)_290px]"
        >
          <span className="block h-4 w-14 bg-line" />
          <span className="flex min-w-0 flex-col gap-3">
            <span className="block h-4 bg-line" style={{ width: `${titleWidth(i)}%` }} />
            <span className="block h-3 bg-line" style={{ width: `${titleWidth(i) / 2}%` }} />
          </span>
          <span className="block h-4 w-18 bg-line" />
        </div>
      ))}
      <p role="status" className={cx('m-0 text-body text-muted', rows > 0 && 'mt-4')}>
        {label}
      </p>
    </div>
  );
}
