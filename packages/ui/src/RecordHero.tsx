import { cx } from './cx';
import { hasActions, heroTitleSize, type RecordHeroProps } from './RecordHero.types';

// The dark band a record page opens with: citation, title, status sentence and controls,
// centred. Presentational: no React Aria, no hooks. It fills the width it is given;
// `data-band` lets the page frame span it across the window when it is a direct child of
// <main>. Accent doesn't show on the band, so --focus-ring gives the library's controls an
// on-masthead ring in it. Native: RecordHero.native.tsx.
export type { RecordHeroProps };

const TITLE = { display: 'text-display', displayMd: 'text-display-md', displaySm: 'text-display-sm' } as const;

export function RecordHero({ number, title, status, actions }: RecordHeroProps) {
  return (
    <div data-band="" className="bg-band text-on-masthead [--focus-ring:var(--on-masthead)]">
      <div className="mx-auto flex max-w-300 flex-col items-center gap-5 px-4 py-10 text-center wrap-break-word tablet:px-8 desktop:px-10 desktop:py-12">
        <div className="flex w-full flex-col items-center gap-4">
          {number ? <p className="m-0 max-w-[24em] text-body">{number}</p> : null}
          <h1 className={cx('m-0 max-w-[24em] font-serif text-balance', TITLE[heroTitleSize(title)])}>{title}</h1>
          {status ? <p className="m-0 max-w-[34em] font-serif text-standfirst text-balance italic">{status}</p> : null}
        </div>
        {hasActions(actions) && <div className="flex flex-wrap justify-center gap-3">{actions}</div>}
      </div>
    </div>
  );
}
