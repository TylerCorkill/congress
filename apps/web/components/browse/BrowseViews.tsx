'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { pool, useAsync } from '@/lib/fetching';
import { CURRENT_CONGRESS, lc, ordinal, PAGE_SIZE } from '@/lib/format';
import { withParams } from '@/lib/routes';
import { Crumbs, ErrorBox, Loading, PageHead, Pager, Spacer } from '../ui';
import { COLLECTIONS, GROUPS, LINKS, type Collection } from './collections';
import { ItemList, useRowDetails } from './common';

// ---------- hub ----------

export function HubView() {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const [counts, setCounts] = useState<Record<string, number>>({});
  // One small request per collection for its size (cached by the proxy).
  useEffect(() => {
    if (demoKey) return;
    const ctrl = new AbortController();
    void pool(
      Object.entries(COLLECTIONS),
      6,
      async ([k, c]) => {
        const { total } = await c.list(dispatch, { congress: CURRENT_CONGRESS, sub: '', offset: 0, limit: 1 });
        if (!ctrl.signal.aborted) setCounts((m) => ({ ...m, [k]: total }));
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, [dispatch, demoKey]);

  const card = (href: string, title: string, blurb: string, n?: string) => (
    <Link key={href} className="card flex flex-col px-4 py-3.5 text-ink hover:border-accent hover:no-underline" href={href}>
      <div className="font-semibold">{title}</div>
      <p className="mt-1 mb-0 flex-1 text-[0.85rem] text-muted">{blurb}</p>
      {n !== undefined && <div className="mt-2 min-h-[1em] text-[0.78rem] font-semibold text-accent tabular-nums">{n}</div>}
    </Link>
  );
  return (
    <>
      <PageHead title="Browse" sub="Everything else in the congress.gov API, from nominations and treaties to the Congressional Record." />
      {GROUPS.map((g) => (
        <section key={g} className="mt-7 first-of-type:mt-0">
          <h2 className="mb-2.5">{g}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
            {(LINKS[g] || []).map((l) => card(l.href, l.title, l.blurb))}
            {Object.entries(COLLECTIONS)
              .filter(([, c]) => c.group === g)
              .map(([k, c]) =>
                card(
                  `/browse/${k}`,
                  c.title,
                  c.blurb,
                  counts[k] != null ? `${counts[k].toLocaleString()}${c.minCongress ? ` in the ${ordinal(CURRENT_CONGRESS)} Congress` : ' total'}` : '',
                ),
              )}
          </div>
        </section>
      ))}
    </>
  );
}

// ---------- one collection ----------

export function CollectionView({ colKey, params }: { colKey: string; params: Record<string, string> }) {
  const col = COLLECTIONS[colKey] as Collection;
  const router = useRouter();
  const dispatch = useAppDispatch();
  const congress = col.minCongress ? Math.min(Math.max(Number(params.congress) || CURRENT_CONGRESS, col.minCongress), CURRENT_CONGRESS) : 0;
  const sub = col.sub && col.sub.options.some(([v]) => v === params[col.sub!.param]) ? params[col.sub.param] : '';
  const offset = Number(params.offset) || 0;
  const size = col.pageSize || PAGE_SIZE;
  const [filter, setFilter] = useState('');
  const [subset, setSubset] = useState<{ items: unknown[]; note: string } | null>(null);
  const [clearSignal, setClearSignal] = useState(0);

  const hrefWith = (o: Record<string, unknown>) =>
    withParams(`/browse/${colKey}`, { congress: col.minCongress ? congress : '', ...(col.sub ? { [col.sub.param]: sub } : {}), ...o });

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

  return (
    <>
      <Crumbs items={[['Browse', '/browse'], [col.title, null]]} />
      <PageHead title={col.title} sub={`${col.blurb}${congress ? ` ${ordinal(congress)} Congress.` : ''}`} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3.5" onSubmit={(e) => e.preventDefault()}>
        {!!col.minCongress && (
          <label className="field">
            Congress
            <select value={congress} onChange={(e) => router.push(hrefWith({ congress: e.target.value }))}>
              {Array.from({ length: CURRENT_CONGRESS - col.minCongress + 1 }, (_, i) => CURRENT_CONGRESS - i).map((c) => (
                <option key={c} value={c}>
                  {ordinal(c)} Congress
                </option>
              ))}
            </select>
          </label>
        )}
        {col.sub && (
          <label className="field">
            {col.sub.name}
            <select value={sub} onChange={(e) => router.push(hrefWith({ [col.sub!.param]: e.target.value }))}>
              {col.sub.options.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field min-w-[180px] flex-1">
          Filter this page
          <input className="w-full" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search this page…" autoComplete="off" />
        </label>
      </form>
      {Viz && q.data && (
        <div className="mb-4 flex flex-col gap-4">
          <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} total={total} items={items} details={pageDetails} showItems={showItems} clearSignal={clearSignal} />
        </div>
      )}
      <div className="card" id="items">
        {subset && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-[18px] py-4 text-[0.85rem]">
            <span>{subset.note}</span>
            <Spacer />
            <button
              type="button"
              onClick={() => {
                setSubset(null);
                setClearSignal((n) => n + 1);
              }}
            >
              Show this page instead
            </button>
          </div>
        )}
        {q.loading ? (
          <Loading msg={`Loading ${lc(col.title)}…`} />
        ) : q.error ? (
          <ErrorBox error={q.error} />
        ) : (
          <>
            <ItemList items={shownItems} cfg={col} details={subset ? details : pageDetails} filter={filter} empty={subset ? 'Nothing here.' : empty} />
            {!subset && (total > size || offset > 0) && <Pager offset={offset} size={size} total={total} hrefFor={(o) => hrefWith({ offset: o || '' })} />}
          </>
        )}
      </div>
      {col.note && <p className="text-[0.85rem] text-muted">{col.note}</p>}
    </>
  );
}
