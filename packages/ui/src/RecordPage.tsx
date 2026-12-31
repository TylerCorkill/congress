import { hasContent, shownFacts, type DetailLayoutProps, type Fact, type FactListProps, type FrameProps, type RecordSectionProps } from './RecordPage.types';

// The pieces of a record page below its band. Presentational: no React Aria, no hooks.
// Native: RecordPage.native.tsx.
export { shownFacts };
export type { DetailLayoutProps, Fact, FactListProps, FrameProps, RecordSectionProps };

/** A part of a record page: an h2, an optional note and the content, with no card. */
export function RecordSection({ title, note, children }: RecordSectionProps) {
  if (!hasContent(children)) return null;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <h2 className="m-0 font-serif text-section text-balance">{title}</h2>
      {note ? <p className="m-0 max-w-[38em] text-small text-pretty text-muted">{note}</p> : null}
      {children}
    </section>
  );
}

/** A centred title inside two hairlines, on surface. */
export function Frame({ title, children }: FrameProps) {
  if (!hasContent(children)) return null;
  return (
    <section className="min-w-0 border border-line-strong p-1">
      <div className="border border-line-strong bg-surface px-5 pt-5 pb-4 tablet:px-6 tablet:pt-6 tablet:pb-5">
        <h2 className="m-0 pb-4 text-center font-serif text-panel text-balance">{title}</h2>
        {children}
      </div>
    </section>
  );
}

/** Labelled facts as a description list; a fact without a value is left out. */
export function FactList({ facts }: FactListProps) {
  const shown = shownFacts(facts);
  if (!shown.length) return null;
  return (
    <dl className="@container m-0 text-body">
      {shown.map(({ label, value }) => (
        // too narrow for two columns (a frame on a 320px phone): the label goes over the value
        <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 border-t border-line py-3 @max-2xs:grid-cols-1">
          <dt className="text-muted">{label}</dt>
          <dd className="m-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// The record layout: sections, with the frames beside them from 1100px (the second column
// only while the aside draws something), two across under them from 700px (one takes the
// whole width) and stacked on a phone.
export function DetailLayout({ children, aside }: DetailLayoutProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-10 desktop:gap-16 desktop:has-[>[data-aside]:not(:empty)]:grid-cols-[minmax(0,1fr)_350px]">
      <div data-beside={hasContent(aside) || undefined} className="flex min-w-0 flex-col gap-10 desktop:gap-12">
        {children}
      </div>
      {hasContent(aside) && (
        <div data-aside="" className="grid grid-cols-1 items-start gap-8 empty:hidden tablet:grid-cols-2 tablet:*:only:col-span-full desktop:grid-cols-1">
          {aside}
        </div>
      )}
    </div>
  );
}
