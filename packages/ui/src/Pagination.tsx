'use client';

import { LinkButton, buttonClass } from './Button';
import { Select } from './Select';
import { cx } from './cx';

// Pages, numbers and Next/Previous, as links so every page has a shareable URL. The links
// go through the app's router and keep the scroll position. A missing page is a disabled
// link (no href), so it stays in the tab order's place but can't be followed.
//
//   21–40 of 1,234                 Previous  1 … 4 [5] 6 … 62  Next   Per page [20]
//
// `numbered` shows page numbers (on by default; off for Newer/Older lists whose count is
// unknown). `sizes` + `onSizeChange` add the per-page select. On phones the numbers hide
// and "Page 5" shows between the buttons.
export function Pagination({
  offset,
  size,
  total,
  hrefFor,
  labels = ['Previous', 'Next'],
  numbered = true,
  sizes,
  onSizeChange,
  className,
  'aria-label': ariaLabel = 'Pages',
}: {
  offset: number;
  size: number;
  total: number;
  hrefFor: (offset: number) => string;
  labels?: [string, string];
  numbered?: boolean;
  sizes?: number[];
  onSizeChange?: (size: number) => void;
  className?: string;
  'aria-label'?: string;
}) {
  const prev = offset > 0;
  const next = offset + size < total;
  const page = Math.floor(offset / size) + 1;
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <nav aria-label={ariaLabel} className={cx('flex flex-wrap items-center gap-2 px-4 py-3', className)}>
      <span className="num text-small text-muted max-md:hidden">
        {total ? `${(offset + 1).toLocaleString()}–${Math.min(offset + size, total).toLocaleString()} of ${total.toLocaleString()}` : ''}
      </span>
      <span className="flex flex-1 items-center gap-1.5 md:ml-auto md:flex-none">
        <LinkButton href={prev ? hrefFor(Math.max(0, offset - size)) : undefined} isDisabled={!prev} routerOptions={{ scroll: false }}>
          {labels[0]}
        </LinkButton>
        {numbered && total > size && (
          <span className="flex items-center gap-1.5 max-md:hidden">
            {pageList(page, pages).map((p, i) =>
              p === 0 ? (
                <span key={`gap${i}`} aria-hidden="true" className="px-1 text-muted">
                  …
                </span>
              ) : p === page ? (
                <span
                  key={p}
                  aria-current="page"
                  className={cx(buttonClass(), 'num min-w-10 border-accent bg-accent-soft px-3 font-semibold text-accent')}
                >
                  {p}
                </span>
              ) : (
                <LinkButton key={p} href={hrefFor((p - 1) * size)} routerOptions={{ scroll: false }} className="num min-w-10 border-line px-3" aria-label={`Page ${p}`}>
                  {p}
                </LinkButton>
              ),
            )}
          </span>
        )}
        <span className="num flex-1 text-center text-control text-muted md:hidden">{total > size ? `Page ${page}` : ''}</span>
        <LinkButton href={next ? hrefFor(offset + size) : undefined} isDisabled={!next} routerOptions={{ scroll: false }}>
          {labels[1]}
        </LinkButton>
      </span>
      {sizes && onSizeChange && (
        <span className="flex items-center gap-2 text-control text-muted max-md:hidden">
          Per page
          <Select
            aria-label="Results per page"
            options={sizes.map((n) => ({ id: String(n), label: String(n) }))}
            value={String(size)}
            onChange={(v) => onSizeChange(Number(v))}
          />
        </span>
      )}
    </nav>
  );
}

// 1 … 4 5 6 … 62: the first and last page, and the current one with its neighbors. 0 is a gap.
export function pageList(page: number, pages: number): number[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: number[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] === 2) out.push(p - 1);
    else if (i > 0 && p - sorted[i - 1] > 2) out.push(0);
    out.push(p);
  });
  return out;
}
