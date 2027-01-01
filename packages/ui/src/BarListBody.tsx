import { barValue } from './BarList.types';

/** A row's label and count over its bar. Spans only, so it can sit in a link or a button. */
export function BarBody({ label, value, pct, note, labelClass }: { label: string; value: number; pct: number; note?: string; labelClass?: string }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-4">
        <span className={labelClass ? `min-w-0 wrap-anywhere ${labelClass}` : 'min-w-0 wrap-anywhere'}>{label}</span>
        <span className="sr-only">, </span>
        <span className="num">{barValue(value)}</span>
      </span>
      {pct > 0 && <span aria-hidden="true" className="mt-1 block h-2.5 min-w-0.5 bg-mark forced-color-adjust-none" style={{ width: `${pct}%` }} />}
      {note ? (
        <>
          <span className="sr-only">, </span>
          <span className="mt-1 block text-small font-normal text-muted">{note}</span>
        </>
      ) : null}
    </>
  );
}
