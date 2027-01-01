'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { GetBillRelatedBillsApiResponse, GetBillSummariesApiArg, GetBillTextsApiArg } from '@congress/api/generated';
import type { BillAmendment, BillCosponsor } from '@congress/api/types';
import { Notice, RadioGroup } from '@congress/ui';
import type { AsyncState } from '@congress/core/fetching';
import {
  billAmendmentRows,
  billCosponsorView,
  billRelatedRows,
  billTextRows,
  shownOfLine,
  summaryHeading,
  useBillSummaries,
  useBillTexts,
  type CosponsorFilter,
} from '@congress/core/views/bill';
import { BILL_TAB_WORDS as WORDS, FROM_CRS, SHOW_COSPONSORS } from '@congress/core/views/billWords';
import { linkCitations } from '@/lib/citations';
import { Part } from '../../refreshFailed';
import { SafeHtml } from '../../ui';

// The bill page's tab panels: hairlines between rows, words rather than tags. The rows'
// words are @congress/core/views/bill's.

// A link of its own, not one in a sentence: 44px tall on a phone.
const link = 'underline underline-offset-4 max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center';
const row = 'flex flex-col gap-1 border-t border-line py-4 first:border-t-0 first:pt-0';
const list = 'm-0 list-none p-0';

const Empty = ({ children }: { children: ReactNode }) => <Notice>{children}</Notice>;
// ---------- cosponsors ----------

export function CosponsorsTab({ count, state: q }: { count: number; state: AsyncState<BillCosponsor[]> }) {
  const [filter, setFilter] = useState<CosponsorFilter>('all');
  if (count === 0) return <Empty>{WORDS.cosponsors.empty}</Empty>;
  const view = billCosponsorView(q.data ?? [], filter);
  return (
    <Part state={q} title={WORDS.cosponsors.failed} label={WORDS.cosponsors.loading} onRetry={q.retry}>
      {() => (
    <div className="flex flex-col gap-4">
      <RadioGroup label={SHOW_COSPONSORS} options={view.filters} value={filter} onChange={setFilter} />
      <h3 className="m-0 font-sans text-body-strong">{view.countLine}</h3>
      {view.rows.length ? (
        <ul className={`${list} grid grid-cols-1 gap-x-10 tablet:grid-cols-2 desktop:grid-cols-3`}>
          {view.rows.map((c) => (
            <li key={c.key} className="flex min-w-0 flex-col gap-0.5 border-t border-line py-3">
              <Link href={c.href} className={`self-start ${link}`}>
                {c.name}
              </Link>
              <span className="text-small text-muted">{c.who}</span>
              <span className="text-small text-muted">{c.when}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{view.empty}</Empty>
      )}
    </div>
      )}
    </Part>
  );
}

// ---------- amendments ----------

export function AmendmentsTab({ count, state: q, congress }: { count: number; state: AsyncState<BillAmendment[]>; congress: number }) {
  if (!count) return <Empty>{WORDS.amendments.empty}</Empty>;
  const rows = billAmendmentRows(q.data ?? [], congress);
  const short = shownOfLine(rows.length, count);
  return (
    <Part state={q} title={WORDS.amendments.failed} label={WORDS.amendments.loading} onRetry={q.retry}>
      {() => (
    <>
      <ul className={list}>
        {rows.map((a) => (
          <li key={a.key} className={row}>
            <span className="flex flex-wrap items-baseline gap-x-3">
              <Link href={a.href} className={`num font-bold ${link}`}>
                {a.number}
              </Link>
              {a.outcome && <span className="font-bold">{a.outcome}</span>}
              {a.date && <span className="num ml-auto text-small text-muted">{a.date}</span>}
            </span>
            {a.purpose && <span>{a.purpose}</span>}
            {a.action && <span className="text-small text-muted">{linkCitations(a.action, congress, a.isoDate)}</span>}
          </li>
        ))}
      </ul>
      {short && <p className="m-0 border-t border-line pt-3 text-small text-muted">{short}</p>}
    </>
      )}
    </Part>
  );
}

// ---------- summaries ----------

export function SummariesTab({ arg }: { arg: GetBillSummariesApiArg }) {
  const { q, list: summaries } = useBillSummaries(arg);
  const [latest, ...older] = summaries;
  const body = () => !latest ? <Empty>{WORDS.summaries.empty}</Empty> : (
    <div className="flex max-w-[38rem] flex-col gap-4">
      <p className="m-0 text-small text-muted">{summaryHeading(latest)}. {FROM_CRS}</p>
      <SafeHtml html={latest.text || ''} />
      {older.map((s, i) => (
        <details key={i} className="border-t border-line pt-3">
          <summary
            className={`min-h-11 cursor-pointer py-2 text-accent focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-accent focus-visible:outline-solid ${link}`}
          >{summaryHeading(s)}</summary>
          <SafeHtml html={s.text || ''} />
        </details>
      ))}
    </div>
  );
  return (
    <Part state={{ loading: q.isLoading, error: q.error, data: q.data }} title={WORDS.summaries.failed} label={WORDS.summaries.loading} onRetry={() => void q.refetch()}>
      {body}
    </Part>
  );
}

// ---------- text ----------

export function TextTab({ arg, refreshKey }: { arg: GetBillTextsApiArg; refreshKey?: number }) {
  const { q, list: versions } = useBillTexts(arg, refreshKey);
  const body = () => !versions.length ? <Empty>{WORDS.text.empty}</Empty> : (
    <ul className={list}>
      {billTextRows(versions).map((t, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line py-4 first:border-t-0 first:pt-0">
          <span>{t.type}</span>
          {t.date && <span className="num text-small text-muted">{t.date}</span>}
          <span className="flex flex-wrap gap-4 max-tablet:w-full tablet:ml-auto">
            {t.formats.map((f) => (
              <a key={f.url} href={f.url} target="_blank" rel="noopener" className={link}>
                {f.label}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Part state={{ loading: q.isLoading, error: q.error, data: q.data }} title={WORDS.text.failed} label={WORDS.text.loading} onRetry={() => void q.refetch()}>
      {body}
    </Part>
  );
}

// ---------- related bills ----------

export function RelatedTab({
  count,
  query: q,
  congress,
}: {
  count: number;
  query: { data?: GetBillRelatedBillsApiResponse; isLoading: boolean; isFetching: boolean; error?: unknown; refetch: () => unknown };
  congress: number;
}) {
  if (!count) return <Empty>{WORDS.related.empty}</Empty>;
  const body = () => (
    <ul className={list}>
      {billRelatedRows(q.data?.relatedBills ?? [], congress).map((r) => (
        <li key={r.key} className={row}>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <Link href={r.href} className={`num font-bold ${link}`}>
              {r.number}
            </Link>
            {r.congress && <span className="text-small text-muted">{r.congress}</span>}
          </span>
          {r.title && <span>{r.title}</span>}
          {(r.relationship || r.identifiedBy) && (
            <span className="flex flex-wrap gap-x-3 text-small text-muted">
              {r.relationship && <span>{r.relationship}</span>}
              {r.identifiedBy && <span>{r.identifiedBy}</span>}
            </span>
          )}
          {r.action && (
            <span className="text-small text-muted">
              {r.date && <span className="num text-ink">{r.date}. </span>}
              {r.action}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <Part state={{ loading: q.isLoading || (q.isFetching && !q.data), error: q.error, data: q.data }} title={WORDS.related.failed} label={WORDS.related.loading} onRetry={() => void q.refetch()}>
      {body}
    </Part>
  );
}
