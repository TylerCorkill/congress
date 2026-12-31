'use client';

import { useCallback, useMemo, useState } from 'react';
import { useAsync, useRefresh } from '../fetching';
import { currentCongress, lc, ordinal, PAGE_SIZE } from '../format';
import { useNavigator, type NavigateOptions } from '../nav';
import { withParams } from '../routes';
import { SECTIONS, sectionOfCollection, type SectionTab } from '../sections';
import { useAppDispatch, useDemoKey } from '../store';
import { COLLECTIONS, type Collection } from './collections';
import { listRows, recordOf, useRowDetails } from './rows';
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

/**
 * The line over a list that says what it shows: the filter's matches, else the note of a
 * chart's subset, else how much of the collection the page is. Empty when there is nothing
 * to count.
 */
export function collectionCountLine({ nouns: [one, many], shown, total, matches, note }: { nouns: [string, string]; shown: number; total: number; matches?: number; note?: string }) {
  const n = (x: number) => x.toLocaleString('en-US');
  if (matches !== undefined) return matches ? `${n(matches)} ${matches === 1 ? 'match' : 'matches'} on this page` : 'Nothing on this page matches. Try a shorter word.';
  if (note) return note;
  return total ? `Showing ${n(shown)} of ${n(total)} ${total === 1 ? one : many}` : '';
}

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
  // "Filter this page", and a subset of items a chart picked, shown in place of the page.
  // Both belong to one page of one filtering: another starts with neither.
  const view = JSON.stringify([colKey, congress, sub, offset]);
  const [local, setLocal] = useState<{ view: string; filter: string; subset: { items: unknown[]; note: string } | null }>({ view, filter: '', subset: null });
  if (local.view !== view) setLocal({ view, filter: '', subset: null });
  const { filter, subset } = local.view === view ? local : { filter: '', subset: null };
  const setFilter = useCallback((filter: string) => setLocal((l) => ({ ...l, filter })), []);
  const setSubset = useCallback((subset: { items: unknown[]; note: string } | null) => setLocal((l) => ({ ...l, subset })), []);
  // Bumped when the list drops a chart's subset, so the chart unpicks too.
  const [clearSignal, setClearSignal] = useState(0);

  const hrefWith = (o: Record<string, unknown>) =>
    withParams(`/browse/${colKey}`, { congress: congress && congress !== currentCongress() ? congress : '', ...(col.sub ? { [col.sub.param]: sub } : {}), ...o });

  const [n, bump] = useRefresh();
  const q = useAsync(() => col.list(dispatch, { congress, sub, offset, limit: size, force: n > 0 }), [colKey, congress, sub, offset, size], true, n);
  const sorted = useCallback((list: unknown[] = []) => (col.sortPage ? [...list].sort(col.sortPage) : list), [col]);
  const items = useMemo(() => sorted(q.data?.items), [q.data, sorted]);
  const total = q.data?.total ?? 0;
  // While another page or filtering of this collection loads, the rows before it stay (dimmed).
  const [kept, setKept] = useState<{ colKey: string; data: NonNullable<typeof q.data> } | null>(null);
  if (q.data && kept?.data !== q.data) setKept({ colKey, data: q.data });
  const old = q.loading && kept?.colKey === colKey ? kept.data : undefined;
  const oldItems = useMemo(() => sorted(old?.items), [old, sorted]);
  const shownItems = subset ? subset.items : items;
  const listed = old ? oldItems : shownItems;
  const details = useRowDetails(listed, col);
  // The page's own details stay with the chart even while a subset is shown.
  const pageDetails = useRowDetails(items, col);
  const showItems = useCallback((list: unknown[] | null, note = '') => setSubset(list ? { items: list, note } : null), [setSubset]);
  const demoKey = useDemoKey();
  const needle = filter.trim();
  const rows = listRows(listed, col, details, demoKey, needle);
  const listTotal = old ? old.total : total;
  // Nothing is counted while the first page loads or after it fails: never "0".
  const countLine =
    !old && (q.loading || q.error)
      ? ''
      : collectionCountLine({ nouns: col.nouns, shown: listed.length, total: listTotal, matches: needle ? rows.length : undefined, note: subset?.note });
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
    /** The page's rows, filtered, as the record list draws them. */
    records: rows.map(recordOf),
    countLine,
    /** The rows are the page before this one, while this one loads. */
    stale: !!old,
    /** The collection's size for the pager, which stays while the next page loads. */
    listTotal,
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
    paged: !subset && (listTotal > size || offset > 0),
    pageHref: (o: number) => hrefWith({ offset: o || '' }),
    /** Pull to refresh: reload the page past the caches (the rows' details stay). */
    refresh: () => {
      setSubset(null);
      bump();
    },
  };
}
