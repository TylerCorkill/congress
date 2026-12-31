// Pager's props on every platform (Pager.tsx / Pager.native.tsx), and the pages both draw.
export type PagerProps = {
  offset: number;
  size: number;
  total: number;
  /** The href of the page starting at an offset (through the app's router). */
  hrefFor: (offset: number) => string;
  /** The link texts, previous first ("Newer", "Older"). */
  labels?: [string, string];
  /** Web only (Tailwind classes). */
  className?: string;
  'aria-label'?: string;
};

export type PagerState = {
  /** "Page 3 of 1,033" */
  count: string;
  /** The offsets the two links go to; undefined on the first and last page. */
  previous?: number;
  next?: number;
};

/** What a Pager draws, or null when everything fits on one page. */
export function pagerState(offset: number, size: number, total: number): PagerState | null {
  // Past the end there is still a way back, even to a single page.
  const past = total > 0 && offset >= total;
  if (!past && total <= size) return null;
  const pages = Math.ceil(total / size);
  const page = past ? pages : Math.floor(offset / size) + 1;
  return {
    count: `Page ${page.toLocaleString('en-US')} of ${pages.toLocaleString('en-US')}`,
    previous: past ? (pages - 1) * size : offset > 0 ? Math.max(0, offset - size) : undefined,
    next: offset + size < total ? offset + size : undefined,
  };
}
