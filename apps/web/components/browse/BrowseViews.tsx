'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useAppDispatch } from '@congress/core/store';
import { useAsync } from '@congress/core/fetching';
import { CURRENT_CONGRESS, lc, ordinal, PAGE_SIZE } from '@congress/core/format';
import { withParams } from '@congress/core/routes';
import { SECTIONS, sectionOfCollection, type SectionTab } from '@congress/core/sections';
import { Button, Notice, SearchField, SegmentedControl, Select } from '@congress/ui';
import { ErrorBox, Loading, Pagination } from '../ui';
import { PageHeader, Panel } from '../page';
import { COLLECTIONS, type Collection } from './collections';
import { ItemList, useRowDetails } from './common';

// ---------- hub ----------

// Hub link text where the section tab's short label isn't enough on its own. Votes lists
// the two chambers; "All roll calls" is the Votes tab itself.
const HUB_TITLE: Record<string, string> = {
  '/': 'Bills and resolutions',
  '/members': 'Members of Congress',
  '/votes?chamber=house': 'House roll calls',
  '/votes?chamber=senate': 'Senate roll calls',
};
const HUB_EXTRA: Record<string, SectionTab[]> = {
  bills: [{ label: 'Laws', href: '/?type=law', blurb: 'Bills that became public or private law.' }],
};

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
        {SECTIONS.map((s) => {
          const tabs = [...s.tabs.filter((t) => t.href !== '/votes'), ...(HUB_EXTRA[s.key] || [])];
          return (
            <Panel key={s.key} padded={false} className="flex flex-col overflow-hidden">
              <h2 className="flex items-baseline gap-2.5 border-b border-line px-5 pt-4 pb-3">
                <span className="font-sans text-label text-gold">{s.n}</span>
                {s.name}
              </h2>
              <ul className="m-0 list-none p-0">
                {tabs.map((t) => (
                  <li key={t.href} className="border-b border-surface-2 last:border-b-0">
                    <Link href={t.href} className="flex flex-col gap-0.5 px-5 py-3 hover:bg-surface-2 hover:no-underline">
                      <span className="text-body font-semibold text-accent">{HUB_TITLE[t.href] || (t.collection && COLLECTIONS[t.collection]?.title) || t.label}</span>
                      <span className="text-small text-muted">{t.blurb}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

// ---------- one collection ----------

// React Aria keys can't be empty; the "all" choice of a sub-filter is '' in the URL.
const ALL = '_all';

// One list page per collection (#4 CollectionList / PhoneCollection): header with the
// sub-filter and "Filter this page", the collection's charts, the results table, pages.
// The Congress comes from ?congress= (the masthead picker writes it).
export function CollectionView({ colKey, params }: { colKey: string; params: Record<string, string> }) {
  const col = COLLECTIONS[colKey] as Collection;
  const router = useRouter();
  const dispatch = useAppDispatch();
  const asked = Number(params.congress);
  const wanted = Number.isInteger(asked) && asked >= 1 && asked <= CURRENT_CONGRESS ? asked : CURRENT_CONGRESS;
  const congress = col.minCongress ? Math.max(wanted, col.minCongress) : 0;
  const sub = col.sub && col.sub.options.some(([v]) => v === params[col.sub!.param]) ? params[col.sub.param] : '';
  const offset = Number(params.offset) || 0;
  const size = col.pageSize || PAGE_SIZE;
  const [filter, setFilter] = useState('');
  const [subset, setSubset] = useState<{ items: unknown[]; note: string } | null>(null);
  const [clearSignal, setClearSignal] = useState(0);
  const [chartsOpen, setChartsOpen] = useState(false);

  const hrefWith = (o: Record<string, unknown>) =>
    withParams(`/browse/${colKey}`, { congress: congress && congress !== CURRENT_CONGRESS ? congress : '', ...(col.sub ? { [col.sub.param]: sub } : {}), ...o });

  const q = useAsync(() => col.list(dispatch, { congress, sub, offset, limit: size }), [colKey, congress, sub, offset, size]);
  const items = useMemo(() => {
    const list = q.data?.items || [];
    return col.sortPage ? [...list].sort(col.sortPage) : list;
  }, [q.data, col]);
  const total = q.data?.total ?? 0;
  const shownItems = subset ? subset.items : items;
  const details = useRowDetails(shownItems, col);
  // The page's own details stay with the chart even while a subset is shown.
  const pageDetails = useRowDetails(items, col);
  const showItems = useCallback((list: unknown[] | null, note = '') => setSubset(list ? { items: list, note } : null), []);
  const empty = `No ${lc(col.title)} found${congress ? ` for the ${ordinal(congress)} Congress` : ''}.`;
  const Viz = col.Viz;
  const section = sectionOfCollection(colKey);
  const pickSub = (v: string) => router.push(hrefWith({ [col.sub!.param]: v, offset: '' }));
  // Short choices (chamber, session) as a segmented control; long ones (type, year) as a select.
  const segmented = col.sub && col.sub.options.length <= 4 && ['chamber', 'session'].includes(col.sub.param);

  return (
    <>
      <PageHeader
        eyebrow={[section?.name, congress && `${ordinal(congress)} Congress`].filter(Boolean).join(' · ')}
        title={col.title}
        blurb={col.blurb}
        actions={
          <>
            {col.sub &&
              (segmented ? (
                <div className="flex flex-col gap-1">
                  <span aria-hidden="true" className="text-label tracking-caps text-muted uppercase">
                    {col.sub.name}
                  </span>
                  <SegmentedControl
                    aria-label={col.sub.name}
                    options={col.sub.options.map(([v, l]) => [v || ALL, l] as [string, string])}
                    value={sub || ALL}
                    onChange={(k) => pickSub(k === ALL ? '' : k)}
                  />
                </div>
              ) : (
                <Select label={col.sub.name} className="min-w-[180px]" options={col.sub.options.map(([id, label]) => ({ id, label }))} value={sub} onChange={pickSub} />
              ))}
            <SearchField label="Filter this page" className="w-[220px] max-md:w-full" value={filter} onChange={setFilter} placeholder="Search this page…" autoComplete="off" />
            <a href={col.site || 'https://www.congress.gov/'} target="_blank" rel="noopener" className="pb-2 text-control font-medium">
              congress.gov ↗
            </a>
          </>
        }
      />
      {!!col.minCongress && wanted < col.minCongress && (
        <Notice>
          congress.gov has {lc(col.title)} from the {ordinal(col.minCongress)} Congress on, so this shows the {ordinal(congress)}.
        </Notice>
      )}
      {Viz && q.data && (
        <>
          {/* Phones fold the charts away behind one button (PhoneCollection). */}
          <Button className="min-h-11 md:hidden" onPress={() => setChartsOpen((o) => !o)} aria-expanded={chartsOpen}>
            {chartsOpen ? 'Hide charts' : 'Show charts'}
          </Button>
          <div className={chartsOpen ? 'flex flex-col gap-6' : 'flex flex-col gap-6 max-md:hidden'}>
            <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} total={total} items={items} details={pageDetails} showItems={showItems} clearSignal={clearSignal} />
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
              items={shownItems}
              cfg={col}
              details={subset ? details : pageDetails}
              filter={filter}
              empty={subset ? 'Nothing here.' : empty}
              head={col.head}
              banner={
                subset && (
                  <>
                    <span className="flex-1">{subset.note}</span>
                    <Button
                      onPress={() => {
                        setSubset(null);
                        setClearSignal((n) => n + 1);
                      }}
                    >
                      Show this page instead
                    </Button>
                  </>
                )
              }
            />
            {!subset && (total > size || offset > 0) && <Pagination offset={offset} size={size} total={total} hrefFor={(o) => hrefWith({ offset: o || '' })} />}
          </>
        )}
      </div>
      {col.note && <p className="m-0 text-small text-muted">{col.note}</p>}
    </>
  );
}
