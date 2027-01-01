import { cx } from './cx';
import { RecordPortrait } from './RecordPortrait';
import { hasActions, heroTitleSize, type RecordHeroProps } from './RecordHero.types';

// The dark band a record page opens with: citation, title, status sentence and controls,
// centred, or beside a portrait from 700px. Presentational: no React Aria, no hooks (the
// portrait is the client component RecordPortrait, which leaves nothing when it fails). It fills the width it is given;
// `data-band` lets the page frame span it across the window when it is a direct child of
// <main>. Accent doesn't show on the band, so --focus-ring gives the library's controls an
// on-masthead ring in it. Native: RecordHero.native.tsx.
export type { RecordHeroProps };

const TITLE = { display: 'text-display', displayMd: 'text-display-md', displaySm: 'text-display-sm' } as const;

// With a portrait the box becomes a row from 700px, but only while the picture is there.
const BESIDE = 'tablet:has-data-portrait:flex-row tablet:has-data-portrait:justify-center tablet:has-data-portrait:gap-10 tablet:has-data-portrait:text-left';

export function RecordHero({ number, title, status, actions, portrait }: RecordHeroProps) {
  const url = portrait?.url;
  // inside the column beside a portrait these follow the column
  const items = url ? '[align-items:inherit]' : 'items-center';
  const body = (
    <>
      <div className={cx('flex w-full flex-col gap-4', items)}>
        {number ? <p className="m-0 max-w-[min(24em,100%)] text-body">{number}</p> : null}
        <h1 className={cx('m-0 max-w-[min(24em,100%)] font-serif text-balance', TITLE[heroTitleSize(title)])}>{title}</h1>
        {status ? <p className="m-0 max-w-[min(34em,100%)] font-serif text-standfirst text-balance italic">{status}</p> : null}
      </div>
      {hasActions(actions) && <div className={cx('flex flex-wrap gap-3', url ? '[justify-content:inherit]' : 'justify-center')}>{actions}</div>}
    </>
  );
  return (
    <div data-band="" className="bg-band text-on-masthead [--focus-ring:var(--on-masthead)]">
      <div className={cx('mx-auto flex max-w-300 flex-col items-center gap-5 px-4 py-10 text-center wrap-break-word tablet:px-8 desktop:px-10 desktop:py-12', url && BESIDE)}>
        {url ? (
          <>
            <RecordPortrait key={url} url={url} name={portrait.name} />
            <div className="flex w-full min-w-0 flex-col items-center justify-center gap-5 tablet:peer-data-portrait:w-auto tablet:peer-data-portrait:items-start tablet:peer-data-portrait:justify-start">
              {body}
            </div>
          </>
        ) : (
          body
        )}
      </div>
    </div>
  );
}
