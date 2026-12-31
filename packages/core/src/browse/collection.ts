'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { congressApi } from '@congress/api/generated';
import { pool, useAsync, useRefresh } from '../fetching';
import { currentCongress, lc, ordinal, PAGE_SIZE } from '../format';
import { useNavigator, type NavigateOptions } from '../nav';
import { withParams } from '../routes';
import { SECTIONS, sectionOfCollection, type SectionKey, type SectionTab } from '../sections';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import { COLLECTIONS, isCounted, type Collection } from './collections';
import { useRowDetails } from './rows';
import { previousCongress } from '../newCongress';

// The Browse pages: the "All collections" hub and one collection's list page
// (/browse/{key}, params from parseCollectionRoute). The web views are
// apps/web/components/browse/BrowseViews.tsx.

// ---------- hub ----------

// Hub link text where the section tab's short label isn't enough on its own.
const HUB_TITLE: Record<string, string> = {
  '/members': 'All members',
  '/browse/house-communications': 'House communications',
};
const HUB_EXTRA: Record<string, SectionTab[]> = {
  bills: [{ label: 'Laws', href: '/?type=law', blurb: 'Bills that became public or private law.' }],
};
const HUB_BLURB: Record<SectionKey, string> = {
  bills: 'What members propose, and how far it gets.',
  members: 'Who serves, where they are from and what they work on.',
  votes: 'Every recorded vote in both chambers.',
  committees: 'Where bills are studied before the floor.',
  senate: 'Business that belongs to the Senate alone.',
  record: 'The printed proceedings, research and letters from agencies.',
};

// "All collections" (#4 BrowseHub): one card per section, listing its tabs.
export const HUB = SECTIONS.map((s) => ({
  key: s.key,
  n: s.n,
  name: s.name,
  blurb: HUB_BLURB[s.key],
  links: [...s.tabs, ...(HUB_EXTRA[s.key] || [])].map((t) => ({ href: t.href, title: HUB_TITLE[t.href] || t.label, blurb: t.blurb })),
}));

// How many records a hub link's page lists, from the smallest request that carries a count;
// undefined: congress.gov gave none. The vote links aren't counted.
function countOf(dispatch: AppDispatch, href: string): (() => Promise<number | undefined>) | null {
  const congress = currentCongress();
  const fetched = async (action: unknown) =>
    (await (dispatch(action as never) as unknown as { unwrap: () => Promise<{ pagination?: { count?: number } }> }).unwrap()).pagination?.count;
  const one = { congress, limit: 1 };
  const { endpoints } = congressApi;
  const opts = { subscribe: false } as const;
  if (href === '/') return () => fetched(endpoints.getBillsByCongress.initiate(one, opts));
  if (href === '/?type=law') return () => fetched(endpoints.getLawsByCongress.initiate(one, opts));
  // Those serving now, as /members shows by default.
  if (href === '/members') return () => fetched(endpoints.getMembersByCongressNumber.initiate({ ...one, currentMember: true }, opts));
  const col = href.startsWith('/browse/') ? COLLECTIONS[href.slice('/browse/'.length)] : undefined;
  if (!col) return null;
  // By Congress: the current one. Others: everything.
  return async () => {
    const r = await col.list(dispatch, { congress: col.minCongress ? Math.max(congress, col.minCongress) : 0, sub: '', offset: 0, limit: 1 });
    return isCounted(r) ? r.total : undefined;
  };
}

/**
 * The hub's counts, by link href: each appears as it arrives, six requests at a time. A link
 * with none (still loading, failed, not counted) is not in the map; a count of 0 is. No
 * requests with the demo key. There is no retry until the page is opened again.
 */
export function useHubCounts(): ReadonlyMap<string, number> {
  const dispatch = useAppDispatch();
  const demo = useDemoKey();
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(() => new Map());
  useEffect(() => {
    if (demo) return;
    const ctrl = new AbortController();
    const tasks = HUB.flatMap((s) => s.links).flatMap(({ href }) => {
      const load = countOf(dispatch, href);
      return load ? [{ href, load }] : [];
    });
    void pool(
      tasks,
      6,
      async ({ href, load }) => {
        const count = await load();
        if (count !== undefined && !ctrl.signal.aborted) setCounts((m) => new Map(m).set(href, count));
      },
      ctrl.signal,
    );
    return () => ctrl.abort();
  }, [dispatch, demo]);
  return counts;
}

// ---------- one collection ----------

// One list page per collection (#4 CollectionList / PhoneCollection): the sub-filter,
// "Filter this page", the page of items with their details, and a subset a chart can swap
// in. The Congress comes from ?congress= (the list's Congress picker writes it).
export function useCollectionView(colKey: string, params: Record<string, string>) {
  const col = COLLECTIONS[colKey] as Collection;
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const asked = Number(params.congress);
  const wanted = Number.isInteger(asked) && asked >= 1 && asked <= currentCongress() ? asked : currentCongress();
  const congress = col.minCongress ? Math.max(wanted, col.minCongress) : 0;
  const sub = col.sub && col.sub.options.some(([v]) => v === params[col.sub!.param]) ? params[col.sub.param] : '';
  const offset = Number(params.offset) || 0;
  const size = col.pageSize || PAGE_SIZE;
  const [filter, setFilter] = useState('');
  // A subset of items a chart picked, shown in place of the page.
  const [subset, setSubset] = useState<{ items: unknown[]; note: string } | null>(null);
  // Bumped when the list drops a chart's subset, so the chart unpicks too.
  const [clearSignal, setClearSignal] = useState(0);

  const hrefWith = (o: Record<string, unknown>) =>
    withParams(`/browse/${colKey}`, { congress: congress && congress !== currentCongress() ? congress : '', ...(col.sub ? { [col.sub.param]: sub } : {}), ...o });

  const [n, bump] = useRefresh();
  const q = useAsync(() => col.list(dispatch, { congress, sub, offset, limit: size, force: n > 0 }), [colKey, congress, sub, offset, size], true, n);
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
  const section = sectionOfCollection(colKey);
  // Nothing of this kind in the current Congress: the one before, if the collection has it.
  const nothing = !q.loading && !q.error && !subset && !total && !items.length && !offset && congress === currentCongress() && congress > col.minCongress!;
  const previous = nothing ? previousCongress(congress, (c) => hrefWith({ congress: c, offset: '' })) : null;

  return {
    col,
    colKey,
    congress,
    sub,
    offset,
    size,
    q,
    items,
    total,
    /** The page, or the subset a chart picked. */
    shownItems,
    /** Details for shownItems. */
    details: subset ? details : pageDetails,
    pageDetails,
    subset,
    showItems,
    clearSignal,
    /** Drop the chart's subset and show the page again. */
    clearSubset: () => {
      setSubset(null);
      setClearSignal((n) => n + 1);
    },
    filter,
    setFilter,
    eyebrow: [section?.name, congress && `${ordinal(congress)} Congress`].filter(Boolean).join(' · '),
    empty: subset ? 'Nothing here.' : `No ${lc(col.title)} found${congress ? ` for the ${ordinal(congress)} Congress` : ''}${previous ? ' yet' : ''}.`,
    /** "See the 119th Congress", under an empty list of the current one. */
    previous,
    /** The collection starts later than the Congress asked for, so it shows its first. */
    clamped: !!col.minCongress && wanted < col.minCongress,
    /** Short choices (chamber, session) suit a segmented control; long ones (type, year) a select. */
    segmented: !!col.sub && col.sub.options.length <= 4 && ['chamber', 'session'].includes(col.sub.param),
    pickSub: (v: string, opts?: NavigateOptions) => nav.push(hrefWith({ [col.sub!.param]: v, offset: '' }), opts),
    /** This collection's page with other params (the Congress picker: { congress, offset: '' }). */
    hrefWith,
    paged: !subset && (total > size || offset > 0),
    pageHref: (o: number) => hrefWith({ offset: o || '' }),
    /** Pull to refresh: reload the page past the caches (the rows' details stay). */
    refresh: () => {
      setSubset(null);
      bump();
    },
  };
}
