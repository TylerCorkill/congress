'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { lc, ordinal } from '@congress/core/format';
import { HUB, useCollectionView } from '@congress/core/browse/collection';
import { Button, LoadingRows, Notice, Pager, PageTitle, RadioGroup, RecordList, SearchField, Select } from '@congress/ui';
import { Empty, NothingYet } from '../ui';
import { CongressPicker, ListPage, PageHeader, Panel } from '../page';
import { COLLECTION_VIZ } from './collections';
import { CommitteeColumns, CongressGrid, MeetingDays, SummaryGrid } from './layouts';

// The Browse pages. The hub's cards and each collection's list, filters and subset come
// from @congress/core/browse/collection; this draws them, with the web's charts.

// ---------- hub ----------

// "All collections" (#4 BrowseHub): one card per section, listing its tabs.
export function HubView() {
  return (
    <>
      <PageHeader
        eyebrow="Index"
        title="All collections"
        blurb="Every kind of record the app reads, grouped the way the top navigation is. The six sections are the everyday way in."
      />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,360px),1fr))] gap-5">
        {HUB.map((s) => (
          <Panel key={s.key} padded={false} className="flex flex-col overflow-hidden">
            <h2 className="flex items-baseline gap-2.5 border-b border-line px-5 pt-4 pb-3">
              <span className="font-sans text-label text-gold">{s.n}</span>
              {s.name}
            </h2>
            <ul className="m-0 list-none p-0">
              {s.links.map((t) => (
                <li key={t.href} className="border-b border-surface-2 last:border-b-0">
                  <Link href={t.href} className="flex flex-col gap-0.5 px-5 py-3 hover:bg-surface-2 hover:no-underline">
                    <span className="text-body font-semibold text-accent">{t.title}</span>
                    <span className="text-small text-muted">{t.blurb}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  );
}

// ---------- one collection ----------

const link =
  'inline-flex min-h-11 items-center text-body-strong text-accent underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

// One collection's list: its name and a sentence, the charts, then the filters, the count
// line, a page of records and the pager.
export function CollectionView({ colKey, params }: { colKey: string; params: Record<string, string> }) {
  const v = useCollectionView(colKey, params);
  const { col, congress, sub, q, subset, stale } = v;
  const Viz = COLLECTION_VIZ[colKey];
  const [chartsOpen, setChartsOpen] = useState(false);
  // The button by the count line and the one in the error go away when pressed: focus moves to the line.
  const line = useRef<HTMLParagraphElement>(null);
  const keepFocus = (act: () => void) => () => {
    line.current!.focus();
    act();
  };
  const loading = (q.loading && !(stale && v.records.length)) || v.awaitingDetails;
  // "Next page" on the last page (or "Previous page" on the first) goes away with the focus
  // on it: the count line takes it then too.
  const offset = useRef(v.offset);
  useEffect(() => {
    if (offset.current === v.offset) return;
    offset.current = v.offset;
    if (document.activeElement === document.body) line.current!.focus({ preventScroll: true });
  }, [v.offset]);

  return (
    <ListPage>
      <PageTitle title={col.title} intro={col.blurb} />
      {v.clamped && (
        <Notice>
          congress.gov has {lc(col.title)} from the {ordinal(col.minCongress!)} Congress on, so this shows the {ordinal(congress)}.
        </Notice>
      )}
      {Viz && v.items.length > 0 && (
        <div className="flex min-w-0 flex-col gap-6">
          {/* Phones fold the charts away behind one button (PhoneCollection). */}
          <Button className="min-h-11 md:hidden" onPress={() => setChartsOpen((o) => !o)} aria-expanded={chartsOpen}>
            {chartsOpen ? 'Hide charts' : 'Show charts'}
          </Button>
          <div className={chartsOpen ? 'flex flex-col gap-6' : 'flex flex-col gap-6 max-md:hidden'}>
            <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} total={v.total} items={v.items} details={v.pageDetails} showItems={v.showItems} clearSignal={v.clearSignal} />
          </div>
        </div>
      )}
      <div id="items" className="flex min-w-0 scroll-mt-4 flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          <SearchField label={col.filterLabel || 'Filter this page'} className="w-full tablet:w-[300px]" value={v.filter} onChange={v.setFilter} autoComplete="off" />
          {col.sub &&
            (col.sub.options.length <= 4 ? (
              <RadioGroup label={col.sub.name} options={col.sub.options} value={sub} onChange={(k) => v.pickSub(k, { scroll: false })} />
            ) : (
              <Select
                label={col.sub.name}
                className="min-w-[180px] max-tablet:w-full"
                options={col.sub.options.map(([id, label]) => ({ id, label }))}
                value={sub}
                onChange={(k) => v.pickSub(k, { scroll: false })}
              />
            ))}
          {col.minCongress && <CongressPicker congress={congress} first={col.minCongress} className="min-w-[180px] max-tablet:w-full" />}
        </div>
        <div className={v.countLine || subset ? 'flex flex-wrap items-center gap-x-6 gap-y-1' : 'sr-only'}>
          <p ref={line} tabIndex={-1} role="status" className="num m-0 text-muted empty:sr-only">
            {v.countLine}
          </p>
          {subset && (
            <Button variant="quiet" onPress={keepFocus(v.clearSubset)}>
              Show this page instead
            </Button>
          )}
        </div>
        {q.error ? (
          <Notice tone="danger" action={<Button onPress={keepFocus(v.refresh)}>Try again</Button>}>
            {q.error.message}
          </Notice>
        ) : loading ? (
          <LoadingRows rows={6} label={`Loading ${lc(col.title)}`} />
        ) : (
          <div aria-busy={stale || undefined} className={[v.columns || v.days || colKey === 'summaries' || colKey === 'congresses' ? 'pt-6' : '', stale ? 'opacity-60' : ''].join(' ').trim() || undefined}>
            {v.columns ? (
              <CommitteeColumns columns={v.columns} />
            ) : v.days ? (
              <MeetingDays days={v.days} />
            ) : colKey === 'summaries' ? (
              <SummaryGrid records={v.records} />
            ) : colKey === 'congresses' ? (
              <CongressGrid records={v.records} />
            ) : (
              <RecordList records={v.records} />
            )}
            {!stale && !v.records.length && !v.filter.trim() && (v.previous ? <NothingYet words={v.empty} previous={v.previous} /> : <Empty>{v.empty}</Empty>)}
          </div>
        )}
        {!q.error && v.paged && <Pager offset={v.offset} size={v.size} total={v.listTotal} hrefFor={v.pageHref} />}
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-2">
          {col.note && <p className="m-0 text-small text-muted">{col.note}</p>}
          <a href={col.site || 'https://www.congress.gov/'} target="_blank" rel="noopener" className={`${link} ml-auto`}>
            Open this list on congress.gov
          </a>
        </div>
      </div>
    </ListPage>
  );
}
