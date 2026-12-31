'use client';

import { useCallback, useMemo, useState } from 'react';
import { useAsync, useRefresh } from '../fetching';
import { currentCongress, lc, ordinal, PAGE_SIZE } from '../format';
import { useNavigator, type NavigateOptions } from '../nav';
import { withParams } from '../routes';
import { SECTIONS, sectionOfCollection, type SectionTab } from '../sections';
import { useAppDispatch } from '../store';
import { COLLECTIONS, type Collection } from './collections';
import { useRowDetails } from './rows';
import { previousCongress } from '../newCongress';

// The Browse pages: the "All collections" hub and one collection's list page
// (/browse/{key}, params from parseCollectionRoute). The web views are
// apps/web/components/browse/BrowseViews.tsx.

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
export const HUB = SECTIONS.map((s) => ({
  key: s.key,
  n: s.n,
  name: s.name,
  links: [...s.tabs.filter((t) => t.href !== '/votes'), ...(HUB_EXTRA[s.key] || [])].map((t) => ({
    href: t.href,
    title: HUB_TITLE[t.href] || (t.collection && COLLECTIONS[t.collection]?.title) || t.label,
    blurb: t.blurb,
  })),
}));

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
