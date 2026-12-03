'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import type { AppDispatch } from '@congress/core/store';
import { allPages, useAsync } from '@congress/core/fetching';
import { day, join, ordinal, PAGE_SIZE, safeUrl, uniqBy } from '@congress/core/format';
import { linkCitations } from '@/lib/citations';
import { collectionHref, voteHref } from '@congress/core/routes';
import { sectionOfCollection } from '@congress/core/sections';
import { Button } from '@congress/ui';
import { Empty, ErrorBox, Loading, Pagination } from '../../ui';
import { Panel, PanelHead, type Crumb } from '../../page';
import { tallyByParty, useRollCall, VoteBreakdown, type VoteRef } from '../../votes';
import { COLLECTIONS } from '../collections';
import { ItemList, useRowDetails, type RowConfig } from '../common';

// Helpers shared by the Browse detail pages: breadcrumbs, load states, panels, paged sub-lists.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export const sub0 = { subscribe: false } as const;
export type Unwrappable<R> = { unwrap: () => Promise<R> };
export const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as Unwrappable<R>).unwrap();
export type Chamber = 'house' | 'senate' | 'joint';

// The crumbs of a record in a collection: "Senate / Nominations / 119th Congress / PN12".
// The Congress crumb shows for by-Congress collections when a congress is given.
export function collectionCrumbs(col: keyof typeof COLLECTIONS, congress?: number | null, tail?: ReactNode): Crumb[] {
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

// Loading / error wrapper for the main record of a detail page.
export function Main<T>({ q, msg, notFound, children }: { q: { data?: T; error?: unknown; isLoading: boolean }; msg: string; notFound: string; children: (d: T) => ReactNode }) {
  if (q.isLoading)
    return (
      <Panel>
        <Loading msg={msg} />
      </Panel>
    );
  if (q.error || !q.data)
    return (
      <Panel>
        <ErrorBox error={q.error || notFound} />
      </Panel>
    );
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

// A panel with the title row on a rule, for lists that run edge to edge (Actions, Nominees).
export function ListPanel({ title, aside, children, id }: { title: ReactNode; aside?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <Panel padded={false} className="overflow-hidden" id={id}>
      <div className="border-b border-line px-5 py-3.5">
        <PanelHead title={title} aside={aside} />
      </div>
      {children}
    </Panel>
  );
}

// A panel's body while its sub-list loads or after it failed.
export function PanelState({ state, children }: { state: { loading: boolean; error?: unknown }; children: () => ReactNode }) {
  if (state.loading) return <Loading />;
  if (state.error) return <ErrorBox error={state.error} />;
  return <>{children()}</>;
}

type ActionItem = {
  actionDate?: string | null;
  actionTime?: string | null;
  text?: string | null;
  type?: string | null;
  committee?: { name?: string | null } | null;
  sourceSystem?: { name?: string | null } | null;
};

// The Actions panel: date, then the text with its citations ("Record Vote Number: 274",
// "H.R. 12") linked in-app, newest first as the API gives them.
export function ActionsPanel({ state, congress, title = 'Actions' }: { state: { data?: ActionItem[] | null; loading: boolean; error?: unknown }; congress: number; title?: string }) {
  const list = useMemo(() => uniqBy(state.data || [], (a) => `${a.actionDate}|${a.text}`), [state.data]);
  return (
    <ListPanel title={title} aside={!!list.length && <span className="num text-small text-muted">{list.length.toLocaleString()}</span>}>
      <PanelState state={state}>
        {() =>
          list.length ? (
            <ol className="m-0 list-none p-0">
              {list.map((a, i) => (
                <li key={i} className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-surface-2 px-5 py-3 text-control first:border-t-0 max-md:grid-cols-1">
                  <span className="num text-muted">
                    {day(a.actionDate)}
                    {a.actionTime ? ' · ' + a.actionTime.slice(0, 5) : ''}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span>{linkCitations(a.text, congress, a.actionDate)}</span>
                    {join(a.type, a.committee?.name, a.sourceSystem?.name) && <span className="text-small text-muted">{join(a.type, a.committee?.name, a.sourceSystem?.name)}</span>}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No actions recorded.</Empty>
          )
        }
      </PanelState>
    </ListPanel>
  );
}

// ---------- roll calls cited by a record ----------

const PARTY_ORDER = ['R', 'D', 'I'] as const;
const PARTY_VAR = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' };
const PARTY_NAME = { D: 'Democrats', R: 'Republicans', I: 'Independents' };

// One cited roll call (#4 NominationDetail "Confirmation vote"): a link to its page, the
// Yea/Nay totals, a bar of the votes by party, and on demand how each member voted.
function RollCallSummary({ vref }: { vref: VoteRef }) {
  // House roll calls cost a congress.gov request; the DEMO_KEY gets just the link.
  const skip = useDemoKey() && vref.chamber === 'House';
  const { data, error, isLoading } = useRollCall(vref, skip);
  const [open, setOpen] = useState(false);
  const t = useMemo(() => (data ? tallyByParty(data) : null), [data]);
  const href = voteHref(vref.chamber, vref.congress, vref.session, vref.roll);
  const total = data?.members.length || 1;
  const bar = t && [
    ...PARTY_ORDER.map((p) => ({ k: `y${p}`, n: t[p].Yes, color: PARTY_VAR[p], faint: false, label: `${t[p].Yes} ${PARTY_NAME[p]} Yea` })),
    { k: 'other', n: t.all.Present + t.all['Not Voting'], color: 'transparent', faint: false, label: `${t.all.Present + t.all['Not Voting']} present or not voting` },
    ...PARTY_ORDER.map((p) => ({ k: `n${p}`, n: t[p].No, color: PARTY_VAR[p], faint: true, label: `${t[p].No} ${PARTY_NAME[p]} Nay` })),
  ];
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3.5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <Link href={href} className="text-control font-medium">
          {vref.chamber === 'Senate' ? 'Senate record vote' : 'House roll call'} {vref.roll}
          {vref.date ? ` · ${day(vref.date)}` : ''}
        </Link>
        {t && (
          <span className="num ml-auto text-control">
            <span className="font-bold text-yes">{t.all.Yes} Yea</span> · <span className="font-bold text-no">{t.all.No} Nay</span>
          </span>
        )}
      </div>
      {vref.label && <span className="text-control text-muted">{vref.label}</span>}
      {skip ? (
        <span className="text-small text-muted">The tally needs a congress.gov API key.</span>
      ) : isLoading ? (
        <Loading msg="Loading the roll call…" />
      ) : error || !data ? (
        <span className="text-small text-muted">
          {vref.chamber === 'House' && vref.congress < 115 ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.' : 'The roll call could not be loaded.'}
          {safeUrl(vref.url) && (
            <>
              {' '}
              <a href={vref.url} target="_blank" rel="noopener">
                Open the official roll call ↗
              </a>
            </>
          )}
        </span>
      ) : (
        <>
          <span role="img" aria-label={bar!.filter((s) => s.n).map((s) => s.label).join(', ')} className="flex h-3.5 overflow-hidden rounded-tag bg-surface-2">
            {bar!
              .filter((s) => s.n)
              .map((s) => (
                <span key={s.k} style={{ width: `${(s.n / total) * 100}%`, background: s.color, opacity: s.faint ? 0.35 : 1 }} />
              ))}
          </span>
          <span className="text-small text-muted">Yea by party, then present or not voting, then Nay (lighter). {data.result}.</span>
          <Button variant="quiet" className="self-start" onPress={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Hide how each member voted' : 'How each member voted'}
          </Button>
          {open && <VoteBreakdown data={data} />}
        </>
      )}
    </div>
  );
}

// A panel of the roll calls a record's actions cite; nothing while there are none.
export function RollCallsPanel({ title, refs, loading, note }: { title: string; refs: VoteRef[]; loading: boolean; note?: ReactNode }) {
  if (!loading && !refs.length) return null;
  return (
    <Panel className="flex flex-col gap-3.5">
      <PanelHead title={title} blurb={note} />
      {loading ? (
        <Loading />
      ) : (
        refs.map((v) => <RollCallSummary key={`${v.chamber}-${v.session}-${v.roll}`} vref={v} />)
      )}
    </Panel>
  );
}

// Linked-records items for cited roll calls.
export const voteItems = (refs: VoteRef[], what?: (v: VoteRef) => string) =>
  refs.map((v) => ({
    label: join(`${v.chamber === 'Senate' ? 'Record vote' : 'Roll call'} ${v.roll}`, day(v.date), what?.(v)),
    href: voteHref(v.chamber, v.congress, v.session, v.roll),
  }));

// One page of a congress.gov sub-list with a pager. Some of these come oldest
// first with no sort option, so for those ask for the size, then page back from
// the end: newest first.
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
      {(q.data?.total ?? 0) > PAGE_SIZE && <Pagination offset={offset} size={PAGE_SIZE} total={q.data!.total} hrefFor={hrefFor} numbered={!oldestFirst} labels={oldestFirst ? ['Newer', 'Older'] : undefined} />}
    </>
  );
}
