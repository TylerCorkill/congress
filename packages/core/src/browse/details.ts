'use client';

import { useMemo } from 'react';
import { allPages, useAsync } from '../fetching';
import { clip, day, join, legLabel, ordinal, PAGE_SIZE, uniqBy } from '../format';
import { apiHref, collectionHref, hasHouseVotes, legHref, voteHref } from '../routes';
import { sectionOfCollection } from '../sections';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import type { Crumb } from '../ui';
import { partyTotalsOf, tallyByParty, type VoteRef } from '../votes';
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
  refresh = 0,
) {
  const dispatch = useAppDispatch();
  return useAsync((signal) => allPages((o, l) => fetchPage(dispatch, o, l), pick, { maxPages, signal }), deps, enabled, refresh);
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
  refresh,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  deps: unknown[];
  refresh?: number;
}) {
  const dispatch = useAppDispatch();
  const q = useAsync(async () => {
    if (!oldestFirst) return fetchPage(dispatch, offset, PAGE_SIZE);
    const { total } = await fetchPage(dispatch, 0, 1);
    const limit = Math.max(0, Math.min(PAGE_SIZE, total - offset));
    const items = limit ? [...(await fetchPage(dispatch, Math.max(0, total - offset - limit), limit)).items].reverse() : [];
    return { items, total };
  }, [...deps, offset], true, refresh);
  const items = useMemo(() => q.data?.items || [], [q.data]);
  const details = useRowDetails(items, cfg);
  const total = q.data?.total ?? 0;
  return { q, items, details, total, pageSize: PAGE_SIZE, pagerLabels: oldestFirst ? (['Newer', 'Older'] as [string, string]) : undefined };
}

const PARTY_ORDER = ['R', 'D', 'I'] as const;
const PARTY_NAME = { D: 'Democrats', R: 'Republicans', I: 'Independents' };

/** One segment of a cited roll call's party bar. */
export type RollCallSegment = { k: string; n: number; party: 'D' | 'R' | 'I' | null; faint: boolean; label: string };

/** Who voted neither way, in a sentence: "1 voted present and 3 did not vote."; '' with no one. */
export function neitherSentence(present: number, notVoting: number): string {
  const parts = [present && `${present.toLocaleString('en-US')} voted present`, notVoting && `${notVoting.toLocaleString('en-US')} did not vote`].filter(Boolean);
  return parts.length ? `${parts.join(' and ')}.` : '';
}

// One roll call a record cites (#4 NominationDetail "Confirmation vote"): its link, the
// Yea/Nay totals and a bar of the votes by party (Yea by party, then present or not voting,
// then Nay). House roll calls cost a congress.gov request; the DEMO_KEY gets just the link.
export function useCitedRollCall(vref: VoteRef) {
  const skip = useDemoKey() && vref.chamber === 'House';
  const { data, error, isLoading, refetch } = useRollCall(vref, skip);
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
    /** The party table's rows. */
    parties: data ? partyTotalsOf(data.members) : [],
    neither: t ? neitherSentence(t.all.Present, t.all['Not Voting']) : '',
    /** Loads it again; undefined when trying again can't help. */
    retry: vref.chamber === 'House' && !hasHouseVotes(vref.congress) ? undefined : () => void refetch(),
    bar,
    total: data?.members.length || 1,
    href: voteHref(vref.chamber, vref.congress, vref.session, vref.roll),
    title: `${vref.chamber === 'Senate' ? 'Senate record vote' : 'House roll call'} ${vref.roll}${vref.date ? ` · ${day(vref.date)}` : ''}`,
    /** Why the tally is missing, when it couldn't load. */
    failure: vref.chamber === 'House' && !hasHouseVotes(vref.congress) ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.' : 'The roll call could not be loaded.',
  };
}

// ---------- plain data for the detail pages ----------

/** Request options for a sub-list page: forceRefetch after a pull to refresh (n > 0). */
export const opts = (n = 0) => ({ subscribe: false, forceRefetch: n > 0 }) as const;

/** A fact in a detail page's fact row; href makes the value a link. Empty values are left out. */
export type Fact = { k: string; v: string | number | null | undefined | false; href?: string | null };
/** A linked record: its label, an optional muted second line, and where it goes. */
export type RecordLink = { label: string; sub?: string | null; href?: string | null };
export type RecordGroup = { section: string; items: RecordLink[] };

// "Committees / Reports / 119th Congress / H. Rept. 119-12": the section, then the
// collection's tab (skipped when it has the section's own name), then the rest.
export function sectionCrumbs(colKey: string, rest: Crumb[]): Crumb[] {
  const s = sectionOfCollection(colKey);
  if (!s) return rest;
  const tab = s.tabs.find((t) => t.collection === colKey);
  return [[s.name, s.tabs[0].href], ...(tab && tab.label !== s.name ? ([[tab.label, tab.href]] as Crumb[]) : []), ...rest];
}
export const congressCrumb = (colKey: string, congress: number): Crumb => [`${ordinal(congress)} Congress`, collectionHref(colKey, { congress })];

type CommitteeRef = { url?: string; name?: string; systemCode?: string; chamber?: string; referralDate?: string; activities?: { name?: string; date?: string }[] };
export const committeeItems = (list: CommitteeRef[] = []): RecordLink[] =>
  list
    .map((c) => ({
      href: apiHref(c.url),
      label: c.name || String(c.systemCode || '').toUpperCase(),
      sub: join(c.chamber, c.referralDate && `referred ${day(c.referralDate)}`, ...(c.activities || []).map((a) => `${a.name} · ${day(a.date)}`)),
    }))
    // one with no name or code would be an empty row
    .filter((c) => c.label);

/** What a committee's tab says when the address is past its last record (the tab's key is the noun). */
export const committeePast = (tab: 'bills' | 'reports' | 'nominations' | 'communications') => `There are no ${tab} on this page.`;

/** A reference is only listed with its number: without one there is nothing to call it or link to. */
export const hasNumber = (x: { number?: unknown }) => x.number != null && x.number !== '';

type LegRef = { url?: string; congress?: number; type?: string; number?: string | number; title?: string };
export const legItems = (list: LegRef[] = []): RecordLink[] =>
  list.filter(hasNumber).map((b) => ({
    href: apiHref(b.url) || legHref(b.congress, b.type, b.number),
    label: legLabel(b.type, b.number),
    sub: join(b.title && clip(b.title, 90), b.congress && `${ordinal(b.congress)} Congress`),
  }));

export const treatyItems = (list: { url?: string; congress?: number; number?: number | string; part?: string }[] = []): RecordLink[] =>
  list.filter((x) => x.congress && hasNumber(x)).map((x) => ({ href: apiHref(x.url), label: `Treaty Doc. ${x.congress}-${x.number}${x.part || ''}` }));

// Text versions come as [{formats: [...]}] or flat [{type, url}].
export type TextFormat = { url?: string; type?: string; isErrata?: string };
export const textFormats = (list: unknown[] = []) => list.flatMap((x) => ((x as { formats?: TextFormat[] }).formats || [x as TextFormat]) as TextFormat[]);

type ActionLike = { actionDate?: string | null; text?: string | null };
// A record's actions, each once (the API repeats some), newest first as the API gives them.
export const uniqActions = <A extends ActionLike>(list: A[] | null | undefined) => uniqBy(list || [], (a) => `${a.actionDate}|${a.text}`);

// The earliest action date whose text passes a test.
export const firstDate = (actions: { actionDate?: string; text?: string }[], test: (t: string) => boolean) =>
  actions
    .filter((a) => a.actionDate && test(a.text || ''))
    .map((a) => a.actionDate!)
    .sort()[0];

/** One step of a progress strip (nomination, treaty). */
export type Step = { label: string; date?: string; done: boolean; final?: boolean; halted?: boolean };

// RTK Query results a page can refetch (forced: past the proxy's disk cache).
export const refetchAll = (...qs: { isUninitialized?: boolean; refetch: () => unknown }[]) => {
  for (const q of qs) if (!q.isUninitialized) void q.refetch();
};
