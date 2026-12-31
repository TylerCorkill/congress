import { countText, type Count, type CountListProps } from './CountList.types';
import { cx } from './cx';

export type { Count, CountListProps };

// Labels with serif numbers, a line over each, for a Frame. Presentational: no React Aria,
// no hooks.
export function CountList({ counts, className }: CountListProps) {
  if (!counts.length) return null;
  return (
    <dl className={cx('m-0 min-w-0', className)}>
      {counts.map(({ label, value }) => (
        <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line py-2.75">
          <dt className="min-w-0 text-body wrap-anywhere">{label}</dt>
          <dd className="num m-0 ml-auto font-serif text-figure-sm">{countText(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
