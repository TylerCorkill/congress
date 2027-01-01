'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { congressApi } from '@congress/api/generated';
import { useTrack, useTrackText } from '../analytics';
import { pool, useAsync, useNow, useRefresh } from '../fetching';
import { currentCongress, lc, ordinal, PAGE_SIZE } from '../format';
import { useNavigator, type NavigateOptions } from '../nav';
import { num } from '../params';
import { withParams } from '../routes';
import { SECTIONS, type SectionKey, type SectionTab } from '../sections';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import { COLLECTIONS, isCounted, wholeList, type Collection } from './collections';
import { committeeColumns, meetingDays } from './groups';
import type { CollectionKey } from './keys';
import { keyFor, listRows, recordOf, useRowDetails } from './rows';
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

/** The hub page's own words. */
export const HUB_PAGE = { title: 'All collections', intro: 'Everything on this site, by section.' };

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

/**
 * The line over a list that says what it shows: the filter's matches, else the note of a
 * chart's subset, else how much of the collection the page is. Empty when there is nothing
 * to count.
 */
export function collectionCountLine({ nouns: [one, many], shown, total, matches, note }: { nouns: [string, string]; shown: number; /** Left out when congress.gov gave no count. */ total?: number; matches?: number; note?: string }) {
  const n = (x: number) => x.toLocaleString('en-US');
  if (matches !== undefined) return matches ? `${n(matches)} ${matches === 1 ? 'match' : 'matches'} on this page` : 'Nothing on this page matches. Try a shorter word.';
  if (note) return note;
  if (total === undefined) return shown ? `Showing ${n(shown)} ${shown === 1 ? one : many}` : '';
  return total ? `Showing ${n(shown)} of ${n(total)} ${total === 1 ? one : many}` : '';
}

// One list page per collection (#4 CollectionList / PhoneCollection): the sub-filter,
// "Filter this page", the page of items with their details, and a subset a chart can swap
// in. The Congress comes from ?congress= (the list's Congress picker writes it).
export function useCollectionView(colKey: CollectionKey, params: Record<string, string>) {
  const col = COLLECTIONS[colKey] as Collection;
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const track = useTrack();
  const trackText = useTrackText(colKey);
  const asked = Number(params.congress);
  const wanted = Number.isInteger(asked) && asked >= 1 && asked <= currentCongress() ? asked : currentCongress();
  const congress = col.minCongress ? Math.max(wanted, col.minCongress) : 0;
  const sub = col.sub && col.sub.options.some(([v]) => v === params[col.sub!.param]) ? params[col.sub.param] : '';
  const offset = col.whole ? 0 : num(params, 'offset');
  const size = col.pageSize || PAGE_SIZE;
  // "Filter this page", and a subset of items a chart picked, shown in place of the page.
  // Both belong to one page of one filtering: another starts with neither.
  const view = JSON.stringify([colKey, congress, sub, offset]);
  // "Show all" belongs to them too.
  const fresh = { view, filter: '', subset: null, all: false };
  const [local, setLocal] = useState<{ view: string; filter: string; subset: { items: unknown[]; note: string } | null; all: boolean }>(fresh);
  if (local.view !== view) setLocal(fresh);
  const { filter, subset, all } = local.view === view ? local : fresh;
  const setFilter = useCallback(
    (filter: string) => {
      trackText(filter);
      setLocal((l) => ({ ...l, filter }));
    },
    [trackText],
  );
  const setSubset = useCallback((subset: { items: unknown[]; note: string } | null) => setLocal((l) => ({ ...l, subset })), []);
  // Bumped when the list drops a chart's subset, so the chart unpicks too.
  const [clearSignal, setClearSignal] = useState(0);

  const hrefWith = (o: Record<string, unknown>) =>
    withParams(`/browse/${colKey}`, { congress: congress && congress !== currentCongress() ? congress : '', ...(col.sub ? { [col.sub.param]: sub } : {}), ...o });

  const [n, bump] = useRefresh();
  const q = useAsync(
    () => (col.whole ? wholeList(col, dispatch, { congress, sub, limit: size, force: n > 0 }) : col.list(dispatch, { congress, sub, offset, limit: size, force: n > 0 })),
    [colKey, congress, sub, offset, size],
    true,
    n,
  );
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
  const matched = listRows(listed, col, details, demoKey, needle);
  // A filter looks through everything and shows every match.
  const rows = col.first && !all && !needle ? matched.slice(0, col.first) : matched;
  const listTotal = old ? old.total : total;
  const listData = old || q.data;
  // Nothing is counted while the first page loads or after it fails: never "0".
  const countLine =
    !old && (q.loading || q.error)
      ? ''
      : col.whole && !col.first && !needle && !subset
        ? ''
        : collectionCountLine({ nouns: col.nouns, shown: col.first ? rows.length : listed.length, total: listData && isCounted(listData) ? listTotal : undefined, matches: needle ? rows.length : undefined, note: subset?.note });
  // Meetings are grouped by the day in each one's record, so the page waits for them all.
  const awaitingDetails = colKey === 'meetings' && !demoKey && listed.some((it, i) => !details.has(keyFor(col, it, i)));
  const now = useNow();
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
    /** "Show all 119", while some rows are held back. */
    more: rows.length < matched.length ? { label: `Show all ${matched.length.toLocaleString('en-US')}`, show: () => setLocal((l) => ({ ...l, all: true })) } : null,
    /** Committees by chamber and parent (other collections: undefined). */
    columns: colKey === 'committees' ? committeeColumns(rows) : undefined,
    /** Meetings by day; undefined with the demo key, which has no records to group by. */
    days: colKey === 'meetings' && !demoKey ? meetingDays(rows, now) : undefined,
    /** The groups can't be drawn yet: show loading rows. */
    awaitingDetails,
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
    // Past the first page, no rows is not "none found": the pager leads back.
    empty: subset ? 'Nothing here.' : offset && !items.length ? 'There is nothing on this page.' : `No ${lc(col.title)} found${congress ? ` for the ${ordinal(congress)} Congress` : ''}${previous ? ' yet' : ''}.`,
    /** "See the 119th Congress", under an empty list of the current one. */
    previous,
    /** The collection starts later than the Congress asked for, so it shows its first. */
    clamped: !!col.minCongress && wanted < col.minCongress,
    /** Short choices (chamber, session) suit a segmented control; long ones (type, year) a select. */
    segmented: !!col.sub && col.sub.options.length <= 4 && ['chamber', 'session'].includes(col.sub.param),
    pickSub: (v: string, opts?: NavigateOptions) => {
      if (v !== sub) track('filter', { list: colKey, name: col.sub!.param });
      nav.push(hrefWith({ [col.sub!.param]: v, offset: '' }), opts);
    },
    /** This collection's page with other params (the Congress picker: { congress, offset: '' }). */
    hrefWith,
    paged: !col.whole && !subset && (listTotal > size || offset > 0),
    pageHref: (o: number) => hrefWith({ offset: o || '' }),
    /** Pull to refresh: reload the page past the caches (the rows' details stay). */
    refresh: () => {
      setSubset(null);
      bump();
    },
  };
}
