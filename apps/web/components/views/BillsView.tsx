'use client';

import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import {
  congressApi,
  useGetBillsByCongressAndBillTypeQuery,
  useGetBillsByCongressQuery,
  useGetLawsByCongressQuery,
} from '@congress/api/generated';
import type { BillDetail, BillListItem } from '@congress/api/types';
import { Button, Empty, Pagination, SearchField, SegmentedControl, Select } from '@congress/ui';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { type BillChamber, CURRENT_CONGRESS, fmtDate, isBillChamber, isBillType, label, ordinal, PAGE_SIZE, TYPE_LABEL, TYPE_NAME, typeInChamber } from '@congress/core/format';
import { billHref, withParams } from '@congress/core/routes';
import { usePooledDetails } from '@congress/core/fetching';
import { BillStage, billStage, SponsorLine, SupportersChip, type SponsorLike } from '../bills';
import { FilterChips, FilterGroup, FilterPanel, PageHeader, ResultRow, ResultsTable, RowNum } from '../page';
import { ErrorBox, Loading } from '../ui';

// congress.gov only sorts lists by updateDate, so the latest-action sorts fetch
// the most recently updated page and reorder it in the browser.
const actionDate = (b: BillListItem) => b.latestAction?.actionDate || '';
const billKey = (b: BillListItem) => `${b.congress}-${String(b.type).toLowerCase()}-${b.number}`;
type Detail = { supporters: number; sponsor?: SponsorLike };
type Details = Map<string, Detail | null>;
const supportersOf = (d: Details, b: BillListItem) => d.get(billKey(b))?.supporters;
const BILL_SORTS: Record<
  string,
  { label: string; api: 'updateDate desc' | 'updateDate asc'; needsCounts?: boolean; compare?: (a: BillListItem, b: BillListItem, details: Details) => number }
> = {
  updated: { label: 'Recently updated', api: 'updateDate desc' },
  'updated-asc': { label: 'Least recently updated', api: 'updateDate asc' },
  action: { label: 'Latest action, newest (this page)', api: 'updateDate desc', compare: (a, b) => actionDate(b).localeCompare(actionDate(a)) },
  'action-asc': { label: 'Latest action, oldest (this page)', api: 'updateDate desc', compare: (a, b) => actionDate(a).localeCompare(actionDate(b)) },
  supporters: {
    label: 'Most supporters (this page)',
    api: 'updateDate desc',
    needsCounts: true,
    // Unknown counts sort last; ties fall back to the newest latest action.
    compare: (a, b, d) => (supportersOf(d, b) ?? -1) - (supportersOf(d, a) ?? -1) || actionDate(b).localeCompare(actionDate(a)),
  },
};

// Chamber (?chamber=house|senate, absent = Both) only narrows the Type list; the type
// drives the query. Picking a type never changes the chamber. Picking a chamber keeps
// the kind of measure (typeInChamber): congress.gov lists one bill type or all of them,
// so "House, all types" would take four merged lists that can't be paged, and All types
// or Became law become that chamber's bills. Both keeps the type.
type Chamber = 'both' | BillChamber;
const TYPE_SHORT: Record<string, string> = {
  hr: 'Bills', s: 'Bills', hjres: 'Joint resolutions', sjres: 'Joint resolutions',
  hconres: 'Concurrent resolutions', sconres: 'Concurrent resolutions', hres: 'Simple resolutions', sres: 'Simple resolutions',
};
function typeOptions(chamber: Chamber): { id: string; label: string; code?: string }[] {
  if (chamber === 'both')
    return [
      { id: '', label: 'All types' },
      { id: 'law', label: 'Became law' },
      ...Object.keys(TYPE_NAME).map((id) => ({ id, label: TYPE_NAME[id], code: TYPE_LABEL[id] })),
    ];
  const prefix = chamber === 'house' ? 'h' : 's';
  return Object.keys(TYPE_NAME)
    .filter((id) => id.startsWith(prefix))
    .map((id) => ({ id, label: TYPE_SHORT[id], code: TYPE_LABEL[id] }));
}

const COLS = 'grid-cols-[104px_minmax(0,1fr)_140px]';
const LIMITS = [20, 50, 100];
const toDateTime = (d: string) => (d ? `${d}T00:00:00Z` : undefined);

// congress.gov's own list: laws by Congress, else a legislation search for the Congress.
function congressGovList(congress: number, type: string) {
  if (type === 'law') return `https://www.congress.gov/public-laws/${ordinal(congress)}-congress`;
  return `https://www.congress.gov/search?q=${encodeURIComponent(JSON.stringify({ congress: [String(congress)], source: 'legislation' }))}`;
}

type Props = { congress: number; chamber: '' | BillChamber; type: string; sort: string; offset: number; from: string; to: string; limit: number };

export function BillsView({ congress, chamber, type, sort: sortParam, offset, from, to, limit }: Props) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const sort = BILL_SORTS[sortParam] ? sortParam : 'updated';
  const cfg = BILL_SORTS[sort];
  const [q, setQ] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // The current filters as URL params (defaults left out).
  const params = { congress: congress === CURRENT_CONGRESS ? '' : congress, chamber, type, sort: sort === 'updated' ? '' : sort, from, to, limit: limit === PAGE_SIZE ? '' : limit };
  const hrefWith = (o: Record<string, unknown>) => withParams('/', { ...params, offset: '', ...o });
  const go = (o: Record<string, unknown>) => router.push(hrefWith(o), { scroll: false });

  // The laws list takes no date range.
  const dates = { fromDateTime: toDateTime(from), toDateTime: toDateTime(to) };
  const page = { congress, sort: cfg.api, limit, offset };
  const laws = useGetLawsByCongressQuery(page, { skip: type !== 'law' });
  const byType = useGetBillsByCongressAndBillTypeQuery({ ...page, ...dates, billType: isBillType(type) ? type : 'hr' }, { skip: !isBillType(type) });
  const all = useGetBillsByCongressQuery({ ...page, ...dates }, { skip: type === 'law' || isBillType(type) });
  const query = type === 'law' ? laws : isBillType(type) ? byType : all;
  const bills = useMemo(() => (query.data?.bills || []) as BillListItem[], [query.data]);
  const total = query.data?.pagination?.count ?? bills.length;
  const stale = query.isFetching && !query.currentData;

  // List items carry neither sponsor nor counts: look each bill up (6 at a time, cached
  // by the proxy) for its sponsor and supporters (sponsor + cosponsors). Skipped on the DEMO_KEY.
  const enrich = !demoKey;
  const details = usePooledDetails<BillListItem, Detail>(
    bills,
    billKey,
    async (b) => {
      const t = String(b.type).toLowerCase();
      if (!isBillType(t)) throw new Error('Not a bill');
      const { bill } = await dispatch(
        congressApi.endpoints.getBill.initiate({ congress: Number(b.congress), billType: t, billNumber: Number(b.number) }, { subscribe: false }),
      ).unwrap();
      return detailOf(bill);
    },
    enrich && bills.length > 0,
  );

  const needle = q.trim().toLowerCase();
  const ordered = cfg.compare ? [...bills].sort((a, b) => cfg.compare!(a, b, details)) : bills;
  const shown = needle
    ? ordered.filter((b) => `${label(b.type, b.number)} ${b.title} ${b.latestAction?.text} ${details.get(billKey(b))?.sponsor?.fullName ?? ''}`.toLowerCase().includes(needle))
    : ordered;
  const counted = bills.filter((b) => details.has(billKey(b))).length;

  // Active filters, each a chip that drops it.
  const chips: { label: string; href: string }[] = [];
  if (congress !== CURRENT_CONGRESS) chips.push({ label: `${ordinal(congress)} Congress`, href: hrefWith({ congress: '' }) });
  // A chamber always comes with one of its own types, whose chip names the chamber too
  // ("House joint resolutions"), so it gets no chip of its own; removing the type chip
  // clears both (House + Bills would just be the House default again).
  if (type) chips.push({ label: type === 'law' ? 'Became law' : `${TYPE_NAME[type] ?? type} (${TYPE_LABEL[type] ?? type})`, href: hrefWith({ type: '', chamber: '' }) });
  if (from && type !== 'law') chips.push({ label: `Updated since ${fmtDate(from)}`, href: hrefWith({ from: '' }) });
  if (to && type !== 'law') chips.push({ label: `Updated until ${fmtDate(to)}`, href: hrefWith({ to: '' }) });
  const url = withParams('/', { ...params, offset: offset || '' });

  const filters = (
    <BillFilters
      key={`${from}|${to}`}
      chamber={chamber || 'both'}
      type={type}
      from={from}
      to={to}
      sort={sort}
      demoKey={demoKey}
      q={q}
      setQ={setQ}
      go={go}
      clearHref={chips.length || sort !== 'updated' ? withParams('/', { congress: params.congress }) : undefined}
    />
  );

  let body: ReactNode;
  if (query.isFetching && !query.data) body = <Loading msg="Loading bills…" />;
  else if (query.error) body = <ErrorBox error={query.error} />;
  else if (cfg.needsCounts && enrich && counted < bills.length) body = <Loading msg={`Counting supporters… ${counted} of ${bills.length}`} />;
  else if (!shown.length) body = <Empty>{needle ? 'No bills on this page match.' : 'No bills match these filters.'}</Empty>;
  else
    body = (
      <ResultsTable
        head={['Number', 'Title · sponsor · latest action', 'Stage']}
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
            <a href={congressGovList(congress, type)} target="_blank" rel="noopener" className="text-control font-medium max-md:hidden">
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
                hrefFor={(o) => withParams('/', { ...params, offset: o || '' })}
                sizes={LIMITS}
                onSizeChange={(n) => go({ limit: n === PAGE_SIZE ? '' : n })}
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

function detailOf(bill?: BillDetail): Detail {
  return { supporters: (bill?.sponsors?.length ? 1 : 0) + (bill?.cosponsors?.count ?? 0), sponsor: bill?.sponsors?.[0] };
}

// ---------- filters ----------

const dateBox =
  'min-h-10 rounded-control border border-line-strong bg-surface px-2.5 py-1.5 font-sans text-control text-ink outline-hidden focus:outline-2 focus:outline-offset-1 focus:outline-solid focus:outline-accent disabled:opacity-50';

function BillFilters({
  chamber,
  type,
  from,
  to,
  sort,
  demoKey,
  q,
  setQ,
  go,
  clearHref,
}: {
  chamber: Chamber;
  type: string;
  from: string;
  to: string;
  sort: string;
  demoKey: boolean;
  q: string;
  setQ: (s: string) => void;
  go: (o: Record<string, unknown>) => void;
  clearHref?: string;
}) {
  // The panel renders twice (aside and phone dialog), so each radio group needs its own name.
  const radioName = useId();
  // Dates apply on blur or Enter: a date input reports every keystroke of the year as a date.
  const [range, setRange] = useState({ from, to });
  const apply = () => {
    if (range.from !== from || range.to !== to) go({ from: range.from, to: range.to });
  };
  const noDates = type === 'law';
  return (
    <FilterPanel clearHref={clearHref}>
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
          onChange={(c) => c !== chamber && go(isBillChamber(c) ? { chamber: c, type: typeInChamber(type, c) } : { chamber: '' })}
        />
      </FilterGroup>
      <FilterGroup legend="Type">
        {typeOptions(chamber).map((o) => (
          <label key={o.id} className="flex min-h-7 cursor-pointer items-center gap-2.5 text-control max-md:min-h-11">
            <input type="radio" name={radioName} checked={type === o.id} onChange={() => go({ type: o.id })} className="size-4 accent-accent" />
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
        options={Object.entries(BILL_SORTS).map(([id, o]) => ({ id, label: o.label + (o.needsCounts && demoKey ? ' (needs API key)' : ''), disabled: o.needsCounts && demoKey }))}
        value={sort}
        onChange={(s) => go({ sort: s === 'updated' ? '' : s })}
      />
      <SearchField label="Filter this page" value={q} onChange={setQ} placeholder="Titles, sponsors, actions…" autoComplete="off" />
    </FilterPanel>
  );
}

// ---------- rows ----------

function BillResult({ b, detail, enrich }: { b: BillListItem; detail: Detail | null | undefined; enrich: boolean }) {
  const stage = billStage(b);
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
        <span className="ml-auto flex items-center gap-2 md:hidden">
          {supporters}
          <BillStage stage={stage} />
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-body font-medium">{b.title}</span>
        {sponsor && (
          <span className="text-small text-muted">
            <SponsorLine s={sponsor} link={false} />
          </span>
        )}
        {b.latestAction && (
          <span className="text-small text-muted max-md:line-clamp-2">
            <span className="num text-ink">{fmtDate(b.latestAction.actionDate)}</span> · {b.latestAction.text}
          </span>
        )}
      </span>
      <span className="flex items-center justify-end gap-2 max-md:hidden">
        {supporters}
        <BillStage stage={stage} />
      </span>
    </ResultRow>
  );
}
