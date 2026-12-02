'use client';

import { LinkButton } from './Button';

// ← Previous | 1–50 of 1,234 | Next →, as links so pages are shareable. The links go
// through the app's router and keep the scroll position. A missing page is a disabled
// link (no href), so it stays in the tab order's place but can't be followed.
export function Pagination({
  offset,
  size,
  total,
  hrefFor,
  labels = ['← Previous', 'Next →'],
  'aria-label': ariaLabel = 'Pages',
}: {
  offset: number;
  size: number;
  total: number;
  hrefFor: (offset: number) => string;
  labels?: [string, string];
  'aria-label'?: string;
}) {
  const prev = offset > 0;
  const next = offset + size < total;
  return (
    <nav aria-label={ariaLabel} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
      <LinkButton href={prev ? hrefFor(Math.max(0, offset - size)) : undefined} isDisabled={!prev} routerOptions={{ scroll: false }}>
        {labels[0]}
      </LinkButton>
      <span className="num text-small text-muted">
        {total ? `${(offset + 1).toLocaleString()}–${Math.min(offset + size, total).toLocaleString()} of ${total.toLocaleString()}` : ''}
      </span>
      <LinkButton href={next ? hrefFor(offset + size) : undefined} isDisabled={!next} routerOptions={{ scroll: false }}>
        {labels[1]}
      </LinkButton>
    </nav>
  );
}
