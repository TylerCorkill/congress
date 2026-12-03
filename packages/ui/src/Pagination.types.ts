// Pagination props on every platform (Pagination.tsx / Pagination.native.tsx), and the
// page list both draw.
export type PaginationProps = {
  offset: number;
  size: number;
  total: number;
  /** The href of the page starting at an offset (through the app's router). */
  hrefFor: (offset: number) => string;
  /** The Previous / Next labels ("Newer", "Older"). */
  labels?: [string, string];
  /** Page numbers (on by default; off for lists whose count is unknown). */
  numbered?: boolean;
  /** With onSizeChange: the "Per page" select. */
  sizes?: number[];
  onSizeChange?: (size: number) => void;
  /** Web only (Tailwind classes). */
  className?: string;
  'aria-label'?: string;
};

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
