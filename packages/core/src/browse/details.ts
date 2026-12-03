'use client';

import { useMemo } from 'react';
import { allPages, useAsync } from '../fetching';
import { day, join, ordinal, PAGE_SIZE } from '../format';
import { collectionHref, voteHref } from '../routes';
import { sectionOfCollection } from '../sections';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import type { Crumb } from '../ui';
import { tallyByParty, type VoteRef } from '../votes';
import { useRollCall } from '../views/rollCall';
import { COLLECTIONS } from './collections';
import { useRowDetails, type RowConfig } from './rows';

// The data side of the Browse detail pages (/nomination/{c}/{id}, /committee/{chamber}/{code},
// ...): breadcrumbs, whole sub-lists, paged sub-lists and cited roll calls. The web pieces
// are in apps/web/components/browse/details.

export const sub0 = { subscribe: false } as const;
export type Unwrappable<R> = { unwrap: () => Promise<R> };
// Dispatch a generated endpoint's initiate() and unwrap it.
export const run = <R>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as Unwrappable<R>).unwrap();
export type Chamber = 'house' | 'senate' | 'joint';

// The crumbs of a record in a collection: "Senate / Nominations / 119th Congress / PN12".
// The Congress crumb shows for by-Congress collections when a congress is given.
export function collectionCrumbs(col: keyof typeof COLLECTIONS, congress?: number | null, tail?: string | null): Crumb[] {
  const section = sectionOfCollection(col);
  const c = COLLECTIONS[col];
  const tab = section?.tabs.find((t) => t.collection === col);
  return [
    ...(section ? ([[section.name, section.tabs[0].href]] as Crumb[]) : []),
    [tab?.label || c.title, collectionHref(col)],
    ...(congress && c.minCongress ? ([[`${ordinal(congress)} Congress`, collectionHref(col, { congress })]] as Crumb[]) : []),
    ...(tail ? ([[tail, null]] as Crumb[]) : []),
  ];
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

// One page of a congress.gov sub-list, with its rows' details. Some of these come oldest
// first with no sort option, so for those ask for the size, then page back from the end:
// newest first.
export function useSubList<T, D>({
  fetchPage,
  cfg,
  oldestFirst,
  offset,
  deps,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  deps: unknown[];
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
  const total = q.data?.total ?? 0;
  return { q, items, details, total, pageSize: PAGE_SIZE, paged: total > PAGE_SIZE, pagerLabels: oldestFirst ? (['Newer', 'Older'] as [string, string]) : undefined };
}

// Linked-records items for cited roll calls.
export const voteItems = (refs: VoteRef[], what?: (v: VoteRef) => string) =>
  refs.map((v) => ({
    label: join(`${v.chamber === 'Senate' ? 'Record vote' : 'Roll call'} ${v.roll}`, day(v.date), what?.(v)),
    href: voteHref(v.chamber, v.congress, v.session, v.roll),
  }));

const PARTY_ORDER = ['R', 'D', 'I'] as const;
const PARTY_NAME = { D: 'Democrats', R: 'Republicans', I: 'Independents' };

/** One segment of a cited roll call's party bar. */
export type RollCallSegment = { k: string; n: number; party: 'D' | 'R' | 'I' | null; faint: boolean; label: string };

// One roll call a record cites (#4 NominationDetail "Confirmation vote"): its link, the
// Yea/Nay totals and a bar of the votes by party (Yea by party, then present or not voting,
// then Nay). House roll calls cost a congress.gov request; the DEMO_KEY gets just the link.
export function useCitedRollCall(vref: VoteRef) {
  const skip = useDemoKey() && vref.chamber === 'House';
  const { data, error, isLoading } = useRollCall(vref, skip);
  const t = useMemo(() => (data ? tallyByParty(data) : null), [data]);
  const bar: RollCallSegment[] | null =
    t &&
    [
      ...PARTY_ORDER.map((p) => ({ k: `y${p}`, n: t[p].Yes, party: p, faint: false, label: `${t[p].Yes} ${PARTY_NAME[p]} Yea` })),
      { k: 'other', n: t.all.Present + t.all['Not Voting'], party: null, faint: false, label: `${t.all.Present + t.all['Not Voting']} present or not voting` },
      ...PARTY_ORDER.map((p) => ({ k: `n${p}`, n: t[p].No, party: p, faint: true, label: `${t[p].No} ${PARTY_NAME[p]} Nay` })),
    ].filter((s) => s.n);
  return {
    skip,
    data,
    error,
    isLoading,
    tally: t,
    bar,
    total: data?.members.length || 1,
    href: voteHref(vref.chamber, vref.congress, vref.session, vref.roll),
    title: `${vref.chamber === 'Senate' ? 'Senate record vote' : 'House roll call'} ${vref.roll}${vref.date ? ` · ${day(vref.date)}` : ''}`,
    /** Why the tally is missing, when it couldn't load. */
    failure: vref.chamber === 'House' && vref.congress < 115 ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.' : 'The roll call could not be loaded.',
  };
}
