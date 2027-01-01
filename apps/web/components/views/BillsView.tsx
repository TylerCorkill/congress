'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { CountList, Empty, Frame, LoadingRows, Pager, RadioGroup, RecordList, SearchField, Select, type ListRecord } from '@congress/ui';
import { BILL_LIMITS, billSortOptions, billTypeOptions, useBillsView, type BillsChamber, type BillsParams } from '@congress/core/views/bills';
import { useCongressCounts } from '@congress/core/views/congressCounts';
import { keepOnClick, useKeptFocus, type Keep } from '../keepFocus';
import { CongressPicker, FilterChips, ListPage, MoreFilters, PageHeader } from '../page';
import { ErrorBox, PreviousLink } from '../ui';

// The Bills list. Data, params and filters come from useBillsView (@congress/core/views/bills).

const linkRing = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

export function BillsView(props: BillsParams) {
  const v = useBillsView(props);
  const { congress, offset, limit, query, total, stale, rows } = v;
  // the whole Congress's totals, over the first page only
  const soFar = useCongressCounts(congress, { skip: offset > 0 });
  // Chips, "Clear", the pager's end links and the way back a Congress all take themselves away.
  const { ref: line, keep } = useKeptFocus<HTMLParagraphElement>(offset);
  const records: ListRecord[] = rows.map(({ status, ...row }) => ({
    ...row,
    testID: 'bill-row',
    // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider
    status: status && (status.plain ? status.text : <span className="line-clamp-2 tablet:line-clamp-3">{status.text}</span>),
  }));
  // An empty list's words are in the count line, which keeps the focus and so has to show something.
  // A page filter that matches nothing has its own count, and the words go below it.
  const nothing = v.body === 'empty' ? (v.notYet?.words ?? (v.needle ? 'No bills on this page match.' : 'No bills match these filters.')) : '';
  let body: ReactNode = null;
  if (v.body === 'loading') body = <LoadingRows rows={6} label="Loading bills…" />;
  else if (v.body === 'error') body = <ErrorBox error={query.error} />;
  else if (v.body === 'counting') body = <LoadingRows rows={6} label={v.countingText} />;
  else if (v.body === 'list') body = <RecordList records={records} statusLayout="sentence" />;
  else if (v.notYet) body = <PreviousLink to={v.notYet.previous} keep={keep} />;
  else if (v.countLine) body = <Empty>{nothing}</Empty>;

  return (
    <ListPage>
      {/* From 1100px the frame is top right beside the title; below, between it and the list. */}
      <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_350px] desktop:gap-16">
        <PageHeader title="Bills" />
        {soFar && (
          <Frame title={soFar.title}>
            <CountList counts={soFar.counts} />
          </Frame>
        )}
      </div>

      <section aria-label="Results" className="flex min-w-0 flex-col gap-5">
        <h2 className="text-section">Latest on bills</h2>
        <BillFilters v={v} keep={keep} />
        <p ref={line} tabIndex={-1} role="status" className={`num m-0 text-muted empty:sr-only ${linkRing}`}>
          {v.countLine || nothing}
        </p>
        {/* While the next page or filter loads, the previous rows stay, dimmed. */}
        <div aria-busy={stale || undefined} className={stale ? 'opacity-60' : 'empty:hidden'}>
          {body}
        </div>
        {!query.error && <Pager offset={offset} size={limit} total={total} hrefFor={v.pageHref} />}
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 pt-6 tablet:pt-8 desktop:pt-10">
          <p className="m-0">
            See{' '}
            <Link href={`/fingerprint/${congress}`} className={`underline underline-offset-4 ${linkRing}`}>
              what this Congress works on
            </Link>
            , by subject, state and party.
          </p>
          <a href={v.siteHref} target="_blank" rel="noopener" className={linkRing}>
            Open this list on congress.gov
          </a>
        </div>
      </section>
    </ListPage>
  );
}

// ---------- filters ----------

const dateBox =
  'min-h-12 w-full min-w-0 border border-line-strong bg-surface px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent disabled:border-dashed disabled:text-muted';

// Search and chamber above the list; type, dates, sort, page size and Congress under "More filters".
function BillFilters({ v, keep }: { v: ReturnType<typeof useBillsView>; keep: Keep }) {
  const { congress, chamber, type, from, to, sort, limit, q, setQ, chips, url } = v;
  // Dates apply on blur or Enter: a date input reports every keystroke of the year as a date.
  // The boxes follow the address when it changes (a chip, Clear, Back) without remounting.
  // A box typed in since keeps its words: the change may be an earlier date arriving late.
  const [range, setRange] = useState({ from, to });
  const [applied, setApplied] = useState({ from, to });
  if (applied.from !== from || applied.to !== to) {
    setApplied({ from, to });
    setRange((r) => ({ from: r.from === applied.from ? from : r.from, to: r.to === applied.to ? to : r.to }));
  }
  const noDates = type === 'law';
  return (
    <MoreFilters
      count={v.moreCount}
      shown={
        <>
          <SearchField label="Filter this page" value={q} onChange={setQ} autoComplete="off" className="w-full tablet:w-[300px]" />
          <RadioGroup
            label="From"
            options={[
              ['both', 'Both'],
              ['house', 'House'],
              ['senate', 'Senate'],
            ]}
            value={chamber}
            onChange={(c: BillsChamber) => v.setChamber(c)}
          />
        </>
      }
      summary={
        <FilterChips
          // only the desktop's address box: nothing to space out on a phone
          className={!chips.length && !v.resetHref ? 'w-full max-md:hidden' : 'w-full'}
          chips={chips}
          keep={keep}
          clear={
            v.resetHref && (
              <Link href={v.resetHref} scroll={false} onClick={keepOnClick(keep, () => setQ(''))} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${linkRing}`}>
                Clear
              </Link>
            )
          }
          aside={
            <code className="rounded-control bg-surface-2 px-2 py-1 text-small break-all text-muted max-md:hidden" title="This list's URL">
              {url}
            </code>
          }
        />
      }
    >
      <Select label="Type" options={billTypeOptions(chamber).map((o) => ({ id: o.id, label: o.code ? `${o.label} (${o.code})` : o.label }))} value={type} onChange={v.setType} />
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault();
          v.setRange(range);
        }}
      >
        {(['from', 'to'] as const).map((k) => (
          <label key={k} className="flex min-w-0 flex-col gap-2 text-body-strong">
            {k === 'from' ? 'Updated from' : 'Updated to'}
            <input type="date" className={dateBox} value={range[k]} disabled={noDates} onChange={(e) => setRange((r) => ({ ...r, [k]: e.target.value }))} onBlur={() => v.setRange(range)} />
          </label>
        ))}
        <button type="submit" hidden />
      </form>
      <Select label="Sort" options={billSortOptions(v.demoKey)} value={sort} onChange={v.setSort} />
      <Select label="Per page" options={BILL_LIMITS.map((n) => ({ id: String(n), label: String(n) }))} value={String(limit)} onChange={(n) => v.setLimit(Number(n))} />
      <CongressPicker congress={congress} />
      {noDates && <span className="text-small text-muted">The laws list has no date filter.</span>}
    </MoreFilters>
  );
}
