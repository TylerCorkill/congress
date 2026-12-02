'use client';

import { useMemo, type ReactNode } from 'react';
import { useAppDispatch } from '@/store/hooks';
import type { AppDispatch } from '@/store/store';
import { allPages, useAsync } from '@/lib/fetching';
import { PAGE_SIZE, safeUrl } from '@/lib/format';
import { withParams } from '@/lib/routes';
import { Crumbs, ErrorBox, Loading, Pagination } from '../../ui';
import { COLLECTIONS } from '../collections';
import { ItemList, useRowDetails, type RowConfig } from '../common';

// Helpers shared by the Browse detail pages: breadcrumbs, load states, paged sub-lists.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export const sub0 = { subscribe: false } as const;
export type Unwrappable<R> = { unwrap: () => Promise<R> };
export const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as Unwrappable<R>).unwrap();
export type Chamber = 'house' | 'senate' | 'joint';

export function BrowseCrumbs({ col, congress, tail }: { col: keyof typeof COLLECTIONS; congress?: number | null; tail?: string }) {
  return (
    <Crumbs
      items={[
        ['Browse', '/browse'],
        [COLLECTIONS[col].title, withParams(`/browse/${col}`, { congress: congress || '' })],
        ...(tail ? ([[tail, null]] as [string, null][]) : []),
      ]}
    />
  );
}

// Loading / error wrapper for the main record of a detail page.
export function Main<T>({ q, msg, notFound, children }: { q: { data?: T; error?: unknown; isLoading: boolean }; msg: string; notFound: string; children: (d: T) => ReactNode }) {
  if (q.isLoading) return <Loading msg={msg} />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return <ErrorBox error={notFound} />;
  return <>{children(q.data)}</>;
}

// Fetch every page of a sub-list through a generated endpoint.
export function useAll<R extends { pagination?: { count?: number; next?: string } }, T>(
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<R>,
  pick: (r: R) => T[] | undefined,
  deps: unknown[],
  enabled = true,
  maxPages = 8,
) {
  const dispatch = useAppDispatch();
  return useAsync((signal) => allPages((o, l) => fetchPage(dispatch, o, l), pick, { maxPages, signal }), deps, enabled);
}

export const SectionsTable = ({ rows }: { rows: { name?: string; startPage?: string | number; endPage?: string | number; text?: { type?: string; url?: string }[] | null }[] }) => (
  <table className="tally plain mt-3">
    <thead>
      <tr>
        <th>Section</th>
        <th>Pages</th>
        <th>Text</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((s, i) => (
        <tr key={i}>
          <td>{s.name}</td>
          <td>
            {s.startPage}–{s.endPage}
          </td>
          <td>
            {(s.text || [])
              .filter((x) => safeUrl(x.url))
              .map((x) => (
                <a key={x.url} className="ml-2" href={x.url} target="_blank" rel="noopener">
                  {x.type} ↗
                </a>
              ))}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

// ---------- amendment ----------

export function SubList<T, D>({
  fetchPage,
  cfg,
  oldestFirst,
  offset,
  hrefFor,
  deps,
  empty,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
  empty: string;
}) {
  const dispatch = useAppDispatch();
  const q = useAsync(async () => {
    if (!oldestFirst) return fetchPage(dispatch, offset, PAGE_SIZE);
    const { total } = await fetchPage(dispatch, 0, 1);
    const limit = Math.max(0, Math.min(PAGE_SIZE, total - offset));
    const items = limit ? [...(await fetchPage(dispatch, Math.max(0, total - offset - limit), limit)).items].reverse() : [];
    return { items, total };
  }, [...deps, offset]);
  const items = useMemo(() => q.data?.items || [], [q.data]);
  const details = useRowDetails(items, cfg);
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <ItemList items={items} cfg={cfg} details={details} empty={empty} />
      {(q.data?.total ?? 0) > PAGE_SIZE && <Pagination offset={offset} size={PAGE_SIZE} total={q.data!.total} hrefFor={hrefFor} />}
    </>
  );
}
