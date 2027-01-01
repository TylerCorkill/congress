'use client';

import { Link } from 'react-aria-components';
import { countName, countText, WIDEST_COUNT, type Count, type CountListProps } from './CountList.types';
import { cx, focusRing } from './styles';

export type { Count, CountListProps };

const row = 'flex flex-wrap items-baseline justify-between py-2.75';
const figure = 'num font-serif text-figure-sm';

// Labels with serif numbers, a line over each, for a Frame.
export function CountList({ counts, className }: CountListProps) {
  if (!counts.length) return null;
  if (counts.some((c) => c.href)) return <CountLinks counts={counts} className={className} />;
  return (
    <dl className={cx('m-0 min-w-0', className)}>
      {counts.map(({ label, value, testID }) => (
        <div key={label} data-testid={testID} className={cx(row, 'gap-x-4 border-t border-line')}>
          <dt className="min-w-0 text-body wrap-anywhere">{label}</dt>
          <dd className={cx(figure, 'm-0 ml-auto')}>{countText(value ?? '')}</dd>
        </div>
      ))}
    </dl>
  );
}

// Each row is one link, with room for its number whether or not it is known yet.
function CountLinks({ counts, className }: CountListProps) {
  return (
    <ul className={cx('m-0 min-w-0 list-none p-0', className)}>
      {counts.map((c) => (
        <li key={c.label} className="border-t border-line">
          <Link href={c.href!} aria-label={countName(c)} data-testid={c.testID} className={cx(row, focusRing, 'group min-h-11 gap-x-3 text-ink hover:no-underline')}>
            {/* the number drops under the label only when the label's longest word leaves it no room */}
            {/* the space keeps the label and the number two words for whatever reads the text */}
            <span className="min-w-min flex-1 text-body underline-offset-4 group-hover:underline">{c.label} </span>
            {/* the widest count, unseen, holds the place */}
            <span className="ml-auto grid justify-items-end">
              <span aria-hidden className={cx(figure, 'invisible col-start-1 row-start-1')}>
                {WIDEST_COUNT}
              </span>
              <span className={cx(figure, 'col-start-1 row-start-1')}>{countText(c.value ?? '')}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
