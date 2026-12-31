'use client';

import { Link } from 'react-aria-components';
import { pagerState, type PagerProps } from './Pager.types';
import { cx, focusRing } from './styles';

export type { PagerProps };

const link = `inline-flex min-h-11 cursor-pointer items-center text-body-strong text-accent underline underline-offset-4 data-hovered:decoration-2 data-pressed:decoration-2 ${focusRing}`;

// "Page 3 of 1,033" and the two text links, which go through the app's router and keep the
// scroll position. Nothing when everything fits on one page.
export function Pager({ offset, size, total, hrefFor, labels = ['Previous page', 'Next page'], className, 'aria-label': ariaLabel = 'Pages' }: PagerProps) {
  const state = pagerState(offset, size, total);
  if (!state) return null;
  const { count, previous, next } = state;
  return (
    <nav aria-label={ariaLabel} className={cx('flex flex-wrap items-center gap-x-4', className)}>
      <span className="num text-body text-muted">{count}</span>
      <span className="ml-auto flex flex-wrap justify-end gap-x-6">
        {previous !== undefined && (
          <Link href={hrefFor(previous)} routerOptions={{ scroll: false }} className={link}>
            {labels[0]}
          </Link>
        )}
        {next !== undefined && (
          <Link href={hrefFor(next)} routerOptions={{ scroll: false }} className={link}>
            {labels[1]}
          </Link>
        )}
      </span>
    </nav>
  );
}
