'use client';

import { usePooledDetails } from '../fetching';
import { lc } from '../format';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import type { Tag, Tone } from '../ui';

// One list row on a Browse page (and the detail pages' sub-lists), as plain data: each app
// draws it (apps/web/components/browse/common.tsx ItemList on the web).

export type RowModel = {
  href?: string | null;
  /** The number column: "H.Amdt. 12", "PN1272-5", "Roll 369". */
  num?: string | null;
  title?: string | null;
  /** Shown (muted) while there's no title. */
  fallback?: string | null;
  /** The one muted line under the title. */
  line?: string | null;
  /** Where it stands, in plain words ("Confirmed", "Agreed to, 51 to 50"). */
  status?: string | null;
  /** The row's date as shown ("Dec 11"; the year only when it isn't this year's). */
  date?: string | null;
  /** More words the "Filter this page" box should match, which the row doesn't show. */
  search?: (string | false | 0 | null | undefined)[];
  /** All the text the filter matches, in place of the fields above. */
  match?: string;
  // What ./groups groups by.
  /** A committee's chamber ("House"), its parent's key, and whether it is a standing one. */
  chamber?: string;
  parent?: string;
  standing?: boolean;
  /** A meeting's Eastern day ("2026-12-23") and moment (Unix ms); unloaded: its record failed to load. */
  day?: string;
  at?: number;
  unloaded?: boolean;
};

// How a list's rows render, and (optionally) how to fetch each row's detail record when
// the list endpoint returns only IDs.
export type RowConfig<T, D = unknown> = {
  row: (item: T, detail?: D | null) => RowModel;
  enrich?: (item: T) => ((dispatch: AppDispatch) => Promise<D>) | null;
  keyOf?: (item: T, i: number) => string;
};

export const keyFor = <T, D>(cfg: RowConfig<T, D>, it: T, i: number) => (cfg.keyOf ? cfg.keyOf(it, i) : String(i));

// The text "Filter this page" matches a row against.
export const rowText = (r: RowModel) => lc(r.match ?? [r.num, r.title || r.fallback, r.line, r.status, r.date, ...(r.search || [])].filter(Boolean).join(' '));

// Fetch each row's detail (6 at a time; skipped on the DEMO_KEY). Returns the map.
export function useRowDetails<T, D>(items: T[], cfg: RowConfig<T, D>): Map<string, D | null> {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const keyOf = (it: T) => (cfg.enrich?.(it) ? keyFor(cfg, it, items.indexOf(it)) : null);
  return usePooledDetails(
    items,
    keyOf,
    (it) => {
      const load = cfg.enrich?.(it);
      // keyOf (above) is null for items whose enrich() is null, so usePooledDetails never loads them.
      /* v8 ignore next */
      if (!load) throw new Error('No detail');
      return load(dispatch);
    },
    !!cfg.enrich && !demoKey,
  );
}

/** A list's rows, each with its key and whether its detail is still loading. */
export type ListRow = { k: string; r: RowModel; pending: boolean };

// The rows of a list, filtered by "Filter this page" (needle). Rows whose detail is still
// loading (and have no title yet) are `pending`: the apps draw a loading row for them.
export function listRows<T, D>(items: T[], cfg: RowConfig<T, D>, details: Map<string, D | null>, demoKey: boolean, filter = ''): ListRow[] {
  const needle = lc(filter).trim();
  const rows = items.map((it, i) => {
    const k = keyFor(cfg, it, i);
    const pending = !!cfg.enrich?.(it) && !demoKey && !details.has(k);
    return { k, r: cfg.row(it, details.get(k)), pending };
  });
  return needle ? rows.filter(({ r }) => rowText(r).includes(needle)) : rows;
}

/** A row as the record list draws it (ListRecord in @congress/ui): the same fields on the web and on phones. */
export const recordOf = ({ k, r, pending }: ListRow) => {
  const loading = pending && !r.title;
  return {
    key: k,
    number: r.num || '',
    // while the detail is on its way, a row without a title of its own goes by its number
    title: r.title || r.fallback || (loading && r.num) || 'Untitled',
    href: r.href || undefined,
    meta: r.line || undefined,
    // A phrase, not a sentence: a period of the official text would sit before the date's comma.
    status: r.status?.replace(/(?<!\.)\.$/, '') || undefined,
    date: r.date || undefined,
    testID: 'collection-row',
    loading,
  };
};

// ---------- status helpers ----------

export const nominationId = (n: { url?: string; number?: number | string; partNumber?: string | number }) =>
  String(n.url || '').match(/nomination\/\d+\/([^?/]+)/)?.[1] || `${n.number}${Number(n.partNumber) ? '-' + Number(n.partNumber) : ''}`;
export const meetingStatusTone = (s?: string): Tone => (/cancel|postpone/i.test(s || '') ? 'bad' : /resched/i.test(s || '') ? 'president' : 'neutral');
export const meetingStatusTag = (s?: string): Tag => ({ label: s || '', tone: meetingStatusTone(s) });
export const cmteNames = (list?: { name?: string }[]) => (list || []).map((c) => c.name).filter(Boolean).join(', ');
export { treatyHref } from '../routes';
