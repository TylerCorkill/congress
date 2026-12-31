// The page frame's one box: 1200px at most, gutters included, with 16px gutters, 32px from
// tablet: (700px) and 40px from desktop: (1100px). The masthead, tabs, notice, footer and
// <main> share it, so their text edges line up.
const gutter = '[--gutter:--spacing(4)] tablet:[--gutter:--spacing(8)] desktop:[--gutter:--spacing(10)]';

export const pageBox = `${gutter} mx-auto w-full max-w-[1200px] px-(--gutter)`;

// <main>: the same box as the middle column of a grid, so a direct child with data-band
// can span the window. A page that starts with a band has no padding above it.
export const pageFrame = [
  gutter,
  'grid w-full grid-cols-[minmax(var(--gutter),1fr)_minmax(0,calc(1200px-2*var(--gutter)))_minmax(var(--gutter),1fr)]',
  'content-start gap-y-6 [&>*]:col-start-2 [&>[data-band]]:col-[1/-1]',
  'pt-6 pb-12 tablet:pt-8 has-[>[data-band]:first-child]:pt-0',
].join(' ');
