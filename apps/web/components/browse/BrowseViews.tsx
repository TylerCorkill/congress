'use client';

import { useEffect, useRef, useState } from 'react';
import { lc, ordinal } from '@congress/core/format';
import { HUB, HUB_PAGE, useCollectionView, useHubCounts } from '@congress/core/browse/collection';
import { Button, CountList, Frame, LoadingRows, Notice, Pager, PageTitle, RadioGroup, RecordList, SearchField, Select } from '@congress/ui';
import { Empty, NothingYet } from '../ui';
import { CongressPicker, ListPage } from '../page';
import { COLLECTION_VIZ } from './collections';
import { CommitteeColumns, CongressGrid, MeetingDays, SummaryGrid } from './layouts';

// The Browse pages. The hub's frames and each collection's list, filters and subset come
// from @congress/core/browse/collection; this draws them, with the web's charts.

// ---------- hub ----------

// "All collections": a frame for each section, its lists with their counts.
export function HubView() {
  const counts = useHubCounts();
  return (
    <ListPage>
      <PageTitle title={HUB_PAGE.title} intro={HUB_PAGE.intro} />
      <div className="grid grid-cols-1 items-start gap-7 tablet:grid-cols-2 desktop:grid-cols-3 desktop:gap-8">
        {HUB.map((s) => (
          <Frame key={s.key} title={s.name}>
            <p className="m-0 pb-4 text-center text-muted text-balance">{s.blurb}</p>
            <CountList counts={s.links.map((l) => ({ label: l.title, href: l.href, value: counts.get(l.href) }))} />
          </Frame>
        ))}
      </div>
    </ListPage>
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
            <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} offset={v.offset} total={v.total} items={v.items} details={v.pageDetails} showItems={v.showItems} clearSignal={v.clearSignal} />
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
