import type { PageTitleProps } from './PageTitle.types';
import { cx } from './cx';

export type { PageTitleProps };

// What a list page opens with: its name in large serif and a sentence on what it holds, on the
// page's own ground (no eyebrow, card or buttons).
export function PageTitle({ title, intro, className }: PageTitleProps) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-3.5 tablet:gap-4 desktop:gap-4.5', className)}>
      <h1 className="m-0 font-serif text-display text-balance wrap-break-word">{title}</h1>
      {intro && <p className="m-0 max-w-[38em] font-serif text-lede text-pretty">{intro}</p>}
    </div>
  );
}
