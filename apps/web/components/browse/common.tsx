'use client';

import { Fragment, type ReactNode } from 'react';
import { useDemoKey } from '@congress/core/store';
import { day, join } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { listRows, meetingStatusTone, type RowConfig, type RowMeta } from '@congress/core/browse/rows';
import type { Tag } from '@congress/core/ui';
import { Empty, Grid, LinkCard, Party, Pill } from '../ui';
import { LoadingRow, ResultRow, ResultsTable, RowNum } from '../page';

// The web rendering of a Browse list's rows. The rows themselves (RowModel, RowConfig,
// useRowDetails and the status helpers) are plain data in @congress/core/browse/rows.

export {
  amendmentOutcome,
  cmteNames,
  keyFor,
  nominationId,
  nominationStatus,
  useRowDetails,
  type RowConfig,
  type RowModel,
} from '@congress/core/browse/rows';

// The results grid every Browse list shares (#4 CollectionList): number, title + meta,
// status. On phones the row stacks and the status moves up beside the number.
export const ROW_COLS = 'grid-cols-[136px_minmax(0,1fr)_140px]';

// A row's meta: one line, or lines of runs (bold runs in <b>).
function Meta({ meta }: { meta: RowMeta }) {
  if (typeof meta === 'string') return <>{meta}</>;
  return (
    <>
      {meta.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {line.map((run, j) => (typeof run === 'string' ? <Fragment key={j}>{run}</Fragment> : <b key={j}>{run.bold}</b>))}
        </span>
      ))}
    </>
  );
}

// Status tags.
const Tags = ({ tags }: { tags?: Tag[] }) => (
  <>
    {/* v8 ignore next -- ItemList renders Tags only when r.side has a label, so tags is never undefined */}
    {(tags || []).map((t, i) => (
      <Pill key={i} tone={t.tone}>
        {t.label}
      </Pill>
    ))}
  </>
);

export function ItemList<T, D>({
  items,
  cfg,
  details,
  filter = '',
  empty = 'Nothing found.',
  head,
  banner,
}: {
  items: T[];
  cfg: RowConfig<T, D>;
  details: Map<string, D | null>;
  filter?: string;
  empty?: string;
  /** Column heads; without them the rows sit in a plain bordered box (sub-lists). */
  head?: [string, string, string];
  /** A strip above the rows (the "showing a subset" note). */
  banner?: ReactNode;
}) {
  const demoKey = useDemoKey();
  const shown = listRows(items, cfg, details, demoKey, filter);
  const body = shown.length ? (
    shown.map(({ k, r, pending }) => {
      const side = r.side?.some((t) => t.label) ? <Tags tags={r.side} /> : null;
      return pending && !r.title ? (
        <LoadingRow key={k} cols={ROW_COLS} num={r.num} />
      ) : (
        <ResultRow key={k} href={r.href} cols={ROW_COLS}>
          <span className="flex items-start gap-2">
            <RowNum>{r.num}</RowNum>
            {side && <span className="ml-auto flex flex-wrap justify-end gap-1.5 md:hidden">{side}</span>}
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-body font-medium">{r.title || r.fallback || 'Untitled'}</span>
            {r.meta && <span className="text-small text-muted">{<Meta meta={r.meta} />}</span>}
          </span>
          <span className="flex flex-wrap items-start justify-end gap-1.5 max-md:hidden">{side}</span>
        </ResultRow>
      );
    })
  ) : (
    <Empty>{items.length ? 'Nothing on this page matches.' : empty}</Empty>
  );
  const top = banner && <div className="flex flex-wrap items-center gap-3 border-b border-line bg-accent-soft px-5 py-3 text-control">{banner}</div>;
  if (head)
    return (
      <ResultsTable head={head} cols={ROW_COLS}>
        {top}
        {body}
      </ResultsTable>
    );
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      {top}
      {body}
    </div>
  );
}

// ---------- shared row/card pieces ----------

type PersonRef = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; state?: string; district?: number; party?: string; sponsorshipDate?: string; sponsorshipWithdrawnDate?: string };
export function MemberCards({ list = [] }: { list?: PersonRef[] }) {
  return (
    <Grid>
      {list.map((c, i) => (
        <LinkCard
          key={`${c.bioguideId}-${i}`}
          href={memberHref(c.bioguideId)}
          name={String(c.fullName || `${c.firstName} ${c.lastName}`).replace(/\s*\[.*\]$/, '')}
          sub={join(
            c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
            c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
          )}
          lead={<Party party={c.party} />}
        />
      ))}
    </Grid>
  );
}

// ---------- status pills ----------

export const MeetingStatusPill = ({ s }: { s?: string }) => <Pill tone={meetingStatusTone(s)}>{s}</Pill>;
