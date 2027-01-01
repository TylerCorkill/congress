import Link from 'next/link';
import type { CommitteeColumn, MeetingDay } from '@congress/core/browse/groups';
import { recordOf, type ListRow } from '@congress/core/browse/rows';
import type { ListRecord } from '@congress/ui';

// The collections that aren't a plain record list (committees, meetings, bill summaries,
// Congresses). Core does the grouping; this draws it.

const title =
  'text-ink no-underline underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';
const list = 'm-0 min-w-0 list-none p-0';

function Title({ record, className }: { record: Pick<ListRecord, 'href' | 'title'>; className: string }) {
  return record.href ? (
    <Link href={record.href} className={`${title} ${className}`}>
      {record.title}
    </Link>
  ) : (
    <span className={className}>{record.title}</span>
  );
}

// ---------- committees ----------

function Committee({ row, indented }: { row: ListRow; indented?: boolean }) {
  const r = recordOf(row);
  return (
    <>
      <Title record={r} className={`block py-2.75 font-serif wrap-break-word ${indented ? 'pl-5 text-body' : 'text-item'}`} />
      {/* One listed on its own says whose it is; under its parent that goes without saying. */}
      {!indented && r.meta && <div className="-mt-2 pb-2.75 text-muted">{r.meta}</div>}
    </>
  );
}

export function CommitteeColumns({ columns }: { columns: CommitteeColumn[] }) {
  if (!columns.length) return null;
  return (
    <div className="grid grid-cols-1 items-start gap-12 tablet:grid-cols-2 desktop:grid-cols-3">
      {columns.map((c) => (
        <section key={c.chamber} className="min-w-0">
          <h2 className="m-0 pb-3.5 text-section">{c.chamber}</h2>
          <ul className={`${list} border-t border-ink`}>
            {c.entries.map((e) => (
              <li key={e.row.k} data-testid="collection-row" className="border-b border-line">
                <Committee row={e.row} />
                {e.subcommittees.length > 0 && (
                  <ul className={list}>
                    {e.subcommittees.map((s) => (
                      <li key={s.k} data-testid="collection-row" className="border-t border-line">
                        <Committee row={s} indented />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------- meetings ----------

/** A committee meeting without its day: the time, then the title, committee, and type or that it's off. */
export function MeetingRow({ record: r }: { record: ListRecord }) {
  return (
    <li
      data-testid={r.testID}
      className="grid grid-cols-1 gap-x-5.5 gap-y-1 border-t border-line py-4 tablet:grid-cols-[112px_minmax(0,1fr)_130px] desktop:grid-cols-[150px_minmax(0,1fr)_190px]"
    >
      {/* An undated meeting keeps the column. */}
      <span className="num min-w-0 font-bold">{r.number}</span>
      <div className="min-w-0 wrap-anywhere">
        <Title record={r} className="-my-2.5 inline-block py-2.5 font-serif text-item" />
        {r.meta && <div className="mt-0.75 text-muted">{r.meta}</div>}
      </div>
      <span className="min-w-0 wrap-anywhere">{r.status}</span>
    </li>
  );
}

export function MeetingDays({ days }: { days: MeetingDay[] }) {
  if (!days.length) return null;
  return (
    <div className="flex min-w-0 flex-col gap-7 border-b border-line">
      {days.map((d) => (
        <section key={d.key} className="min-w-0">
          <h2 className="m-0 pb-3.5 text-panel">{d.heading}</h2>
          <ul className={list}>
            {d.rows.map((row) => (
              <MeetingRow key={row.k} record={recordOf(row)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------- bill summaries ----------

// Short pieces, newest first across the rows.
export function SummaryGrid({ records }: { records: ListRecord[] }) {
  if (!records.length) return null;
  return (
    <ul className={`${list} grid grid-cols-1 gap-10 tablet:grid-cols-2 desktop:grid-cols-3`}>
      {records.map((r) => (
        <li key={r.key} data-testid={r.testID} className="flex min-w-0 flex-col gap-2.5 border-t border-ink pt-4.5 wrap-break-word">
          <Title record={r} className="-my-2.5 py-2.5 font-serif text-panel text-balance" />
          {r.meta && <span className="font-serif text-reading">{r.meta}</span>}
          <span className="num text-muted">
            {[r.number, r.date].filter(Boolean).join(', ')}
            <br />
            {r.status}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------- Congresses ----------

export function CongressGrid({ records }: { records: ListRecord[] }) {
  if (!records.length) return null;
  return (
    <ul className={`${list} grid grid-cols-1 gap-x-8 gap-y-8.5 tablet:grid-cols-3 desktop:grid-cols-4`}>
      {records.map((r) => (
        <li key={r.key} data-testid={r.testID} className="min-w-0 border-t border-ink pt-3.5">
          <Title record={r} className="-my-2.5 inline-block py-2.5 font-serif text-panel" />
          <span className="num block text-muted">{r.number}</span>
          <span className="block text-muted">{r.meta}</span>
          {r.status && <span className="block font-bold">{r.status}</span>}
        </li>
      ))}
    </ul>
  );
}
