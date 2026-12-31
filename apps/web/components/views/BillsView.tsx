'use client';

import { useId, useState, type ReactNode } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import type { BillListItem } from '@congress/api/types';
import type { WithStatus } from '@congress/core/bills';
import { Button, Empty, Pagination, SearchField, SegmentedControl, Select } from '@congress/ui';
import { fmtDate, label, ordinal } from '@congress/core/format';
import { billHref } from '@congress/core/routes';
import { BILL_LIMITS, billKey, billSortOptions, billTypeOptions, useBillsView, type BillRowDetail, type BillsChamber, type BillsParams } from '@congress/core/views/bills';
import { SponsorLine, SupportersChip } from '../bills';
import { CongressPicker, FilterChips, FilterGroup, FilterPanel, PageHeader, ResultRow, ResultsTable, RowNum } from '../page';
import { ErrorBox, Loading } from '../ui';

// The Bills list. Data, params and filters come from useBillsView (@congress/core/views/bills).

const COLS = 'grid-cols-[104px_minmax(0,1fr)_140px]';

export function BillsView(props: BillsParams) {
  const v = useBillsView(props);
  const { congress, from, to, offset, limit, query, bills, total, stale, enrich, details, shown, chips, url } = v;
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = (
    <BillFilters key={`${from}|${to}`} v={v} />
  );

  let body: ReactNode;
  if (v.body === 'loading') body = <Loading msg="Loading bills…" />;
  else if (v.body === 'error') body = <ErrorBox error={query.error} />;
  else if (v.body === 'counting') body = <Loading msg={`Counting supporters… ${v.counted} of ${bills.length}`} />;
  else if (v.body === 'empty') body = <Empty>{v.needle ? 'No bills on this page match.' : 'No bills match these filters.'}</Empty>;
  else
    body = (
      <ResultsTable
        head={['Number', 'Title · sponsor · what happened', enrich ? 'Supporters' : '']}
        cols={COLS}
        className="max-md:overflow-visible max-md:border-0 max-md:bg-transparent max-md:shadow-none"
      >
        {shown.map((b) => (
          <BillResult key={billKey(b)} b={b} detail={details.get(billKey(b))} enrich={enrich} />
        ))}
      </ResultsTable>
    );

  return (
    <>
      <PageHeader
        eyebrow={`${ordinal(congress)} Congress`}
        title="Bills"
        actions={
          <>
            <a href={v.siteHref} target="_blank" rel="noopener" className="text-control font-medium max-md:hidden">
              Open this list on congress.gov
            </a>
            <Button className="md:hidden" onPress={() => setFiltersOpen(true)}>
              <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-none stroke-current stroke-[1.6] [stroke-linecap:round]">
                <path d="M2 4h12M4.5 8h7M7 12h2" />
              </svg>
              Filters
              {chips.length > 0 && (
                <span className="num rounded-full bg-accent-soft px-1.5 text-small font-bold text-accent">
                  {chips.length}
                  <span className="sr-only"> active</span>
                </span>
              )}
            </Button>
          </>
        }
      />

      {/* The chips sit above both columns so the filter card and the results card share a top edge. */}
      <div className="flex flex-col gap-3.5">
        <FilterChips
          chips={chips}
          aside={
            <code className="rounded-control bg-surface-2 px-2 py-1 text-small break-all text-muted max-md:hidden" title="This list's URL">
              {url}
            </code>
          }
        />
        <div className="flex flex-wrap items-start gap-6">
          <div className="max-w-[280px] flex-[1_1_240px] max-md:hidden">{filters}</div>

          <section aria-label="Results" className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5">
            {/* While the next page or filter loads, the previous rows stay, dimmed. */}
            <div aria-busy={stale || undefined} className={stale ? 'opacity-60' : undefined}>
              {body}
            </div>
            {!query.error && bills.length > 0 && (
              <Pagination
                className="px-0"
                offset={offset}
                size={limit}
                total={total}
                hrefFor={v.pageHref}
                sizes={BILL_LIMITS}
                onSizeChange={v.setLimit}
              />
            )}
          </section>
        </div>
      </div>

      <ModalOverlay isOpen={filtersOpen} onOpenChange={setFiltersOpen} isDismissable className="fixed inset-0 z-40 bg-navy/40 md:hidden">
        <Modal className="fixed inset-x-0 bottom-0 max-h-[90dvh] overflow-y-auto rounded-t-card bg-bg p-4 outline-hidden">
          <Dialog aria-label="Filters" className="flex flex-col gap-3 outline-hidden">
            <div className="flex items-center">
              <h2 className="font-sans text-heading">Filters</h2>
              <Button variant="quiet" className="ml-auto min-h-11" onPress={() => setFiltersOpen(false)}>
                Done
              </Button>
            </div>
            {filters}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}

// ---------- filters ----------

const dateBox =
  'min-h-10 rounded-control border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-control text-ink outline-hidden focus:outline-2 focus:outline-offset-1 focus:outline-solid focus:outline-accent disabled:opacity-50';

function BillFilters({ v }: { v: ReturnType<typeof useBillsView> }) {
  const { congress, chamber, type, from, to, sort, demoKey, q, setQ } = v;
  // The panel renders twice (aside and phone dialog), so each radio group needs its own name.
  const radioName = useId();
  // Dates apply on blur or Enter: a date input reports every keystroke of the year as a date.
  const [range, setRange] = useState({ from, to });
  const apply = () => v.setRange(range);
  const noDates = type === 'law';
  return (
    <FilterPanel clearHref={v.clearHref}>
      <CongressPicker congress={congress} />
      <FilterGroup legend="Chamber">
        <SegmentedControl
          aria-label="Chamber"
          className="w-full [&>*]:min-h-10 [&>*]:flex-1"
          options={[
            ['both', 'Both'],
            ['house', 'House'],
            ['senate', 'Senate'],
          ]}
          value={chamber}
          onChange={(c: BillsChamber) => v.setChamber(c)}
        />
      </FilterGroup>
      <FilterGroup legend="Type">
        {billTypeOptions(chamber).map((o) => (
          <label key={o.id} className="flex min-h-7 cursor-pointer items-center gap-2.5 text-control max-md:min-h-11">
            <input type="radio" name={radioName} checked={type === o.id} onChange={() => v.setType(o.id)} className="size-4 shrink-0 accent-accent" />
            {o.label}
            {o.code && <span className="ml-auto text-small text-muted">{o.code}</span>}
          </label>
        ))}
      </FilterGroup>
      <FilterGroup legend="Updated">
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          {(['from', 'to'] as const).map((k) => (
            <label key={k} className="flex flex-col gap-1 text-small text-muted">
              {k === 'from' ? 'From' : 'To'}
              <input
                type="date"
                className={dateBox}
                value={range[k]}
                disabled={noDates}
                onChange={(e) => setRange((r) => ({ ...r, [k]: e.target.value }))}
                onBlur={apply}
              />
            </label>
          ))}
          {noDates && <span className="text-small text-muted">The laws list has no date filter.</span>}
          <button type="submit" hidden />
        </form>
      </FilterGroup>
      <Select
        label="Sort"
        options={billSortOptions(demoKey)}
        value={sort}
        onChange={v.setSort}
      />
      <SearchField label="Filter this page" value={q} onChange={setQ} placeholder="Titles, sponsors, actions…" autoComplete="off" />
    </FilterPanel>
  );
}

// ---------- rows ----------

function BillResult({ b, detail, enrich }: { b: WithStatus<BillListItem & { laws?: unknown[] }>; detail: BillRowDetail | null | undefined; enrich: boolean }) {
  const sponsor = detail?.sponsor;
  const supporters = enrich && <SupportersChip n={detail === undefined ? undefined : (detail?.supporters ?? null)} />;
  return (
    <ResultRow
      href={billHref(b.congress, String(b.type).toLowerCase(), b.number)}
      cols={COLS}
      className="max-md:mb-2 max-md:gap-y-1 max-md:rounded-card max-md:border max-md:border-line max-md:bg-surface max-md:px-3.5 max-md:py-3 max-md:first:border-t"
    >
      <span className="flex items-center gap-2">
        <RowNum>{label(b.type, b.number)}</RowNum>
        <span className="ml-auto md:hidden">{supporters}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
        <span className="text-body font-medium">{b.title}</span>
        {sponsor && (
          <span className="text-small text-muted">
            <SponsorLine s={sponsor} link={false} />
          </span>
        )}
        {b.status && (
          // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider
          <span className={`text-small text-muted${b.status.plain ? '' : ' line-clamp-2 md:line-clamp-3'}`}>
            {b.latestAction && (
              <>
                <span className="num text-ink">{fmtDate(b.latestAction.actionDate)}</span> ·{' '}
              </>
            )}
            {b.status.text}
          </span>
        )}
      </span>
      <span className="flex justify-end max-md:hidden">{supporters}</span>
    </ResultRow>
  );
}
