'use client';

import Link from 'next/link';
import { useState } from 'react';
import { lc, ordinal } from '@congress/core/format';
import { HUB, useCollectionView } from '@congress/core/browse/collection';
import { Button, Notice, SearchField, SegmentedControl, Select } from '@congress/ui';
import { ErrorBox, Loading, Pagination, PreviousLink } from '../ui';
import { CongressPicker, PageHeader, Panel } from '../page';
import { COLLECTION_VIZ } from './collections';
import { ItemList } from './common';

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

// React Aria keys can't be empty; the "all" choice of a sub-filter is '' in the URL.
const ALL = '_all';

// One list page per collection (#4 CollectionList / PhoneCollection): header with the
// sub-filter and "Filter this page", the collection's charts, the results table, pages.
export function CollectionView({ colKey, params }: { colKey: string; params: Record<string, string> }) {
  const v = useCollectionView(colKey, params);
  const { col, congress, sub, q, subset } = v;
  const [chartsOpen, setChartsOpen] = useState(false);
  const Viz = COLLECTION_VIZ[colKey];

  return (
    <>
      <PageHeader
        eyebrow={v.eyebrow}
        title={col.title}
        blurb={col.blurb}
        actions={
          <>
            {col.minCongress && <CongressPicker congress={congress} first={col.minCongress} className="min-w-[180px]" />}
            {col.sub &&
              (v.segmented ? (
                <div className="flex flex-col gap-1">
                  <span aria-hidden="true" className="text-label tracking-caps text-muted uppercase">
                    {col.sub.name}
                  </span>
                  <SegmentedControl
                    aria-label={col.sub.name}
                    options={col.sub.options.map(([v, l]) => [v || ALL, l] as [string, string])}
                    value={sub || ALL}
                    onChange={(k) => v.pickSub(k === ALL ? '' : k)}
                  />
                </div>
              ) : (
                <Select label={col.sub.name} className="min-w-[180px]" options={col.sub.options.map(([id, label]) => ({ id, label }))} value={sub} onChange={v.pickSub} />
              ))}
            <SearchField label="Filter this page" className="w-[220px] max-md:w-full" value={v.filter} onChange={v.setFilter} placeholder="Search this page…" autoComplete="off" />
            <a href={col.site || 'https://www.congress.gov/'} target="_blank" rel="noopener" className="pb-2 text-control font-medium">
              congress.gov ↗
            </a>
          </>
        }
      />
      {v.clamped && (
        <Notice>
          congress.gov has {lc(col.title)} from the {ordinal(col.minCongress!)} Congress on, so this shows the {ordinal(congress)}.
        </Notice>
      )}
      {Viz && v.items.length > 0 && (
        <>
          {/* Phones fold the charts away behind one button (PhoneCollection). */}
          <Button className="min-h-11 md:hidden" onPress={() => setChartsOpen((o) => !o)} aria-expanded={chartsOpen}>
            {chartsOpen ? 'Hide charts' : 'Show charts'}
          </Button>
          <div className={chartsOpen ? 'flex flex-col gap-6' : 'flex flex-col gap-6 max-md:hidden'}>
            <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} total={v.total} items={v.items} details={v.pageDetails} showItems={v.showItems} clearSignal={v.clearSignal} />
          </div>
        </>
      )}
      <div id="items" className="flex scroll-mt-4 flex-col gap-2">
        {q.loading ? (
          <Panel>
            <Loading msg={`Loading ${lc(col.title)}…`} />
          </Panel>
        ) : q.error ? (
          <Panel>
            <ErrorBox error={q.error} />
          </Panel>
        ) : (
          <>
            <ItemList
              items={v.shownItems}
              cfg={col}
              details={v.details}
              filter={v.filter}
              empty={v.empty}
              head={col.head}
              banner={
                subset && (
                  <>
                    <span className="flex-1">{subset.note}</span>
                    <Button onPress={v.clearSubset}>Show this page instead</Button>
                  </>
                )
              }
            />
            {v.previous && (
              <div>
                <PreviousLink to={v.previous} />
              </div>
            )}
            {v.paged && <Pagination offset={v.offset} size={v.size} total={v.total} hrefFor={v.pageHref} />}
          </>
        )}
      </div>
      {col.note && <p className="m-0 text-small text-muted">{col.note}</p>}
    </>
  );
}
