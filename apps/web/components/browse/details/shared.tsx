'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import type { AppDispatch } from '@congress/core/store';
import { day, join, safeUrl, uniqBy } from '@congress/core/format';
import { useCitedRollCall, useSubList } from '@congress/core/browse/details';
import type { RowConfig } from '@congress/core/browse/rows';
import type { VoteRef } from '@congress/core/votes';
import { linkCitations } from '@/lib/citations';
import { Button } from '@congress/ui';
import { Empty, ErrorBox, Loading, Pagination } from '../../ui';
import { Panel, PanelHead } from '../../page';
import { VoteBreakdown } from '../../votes';
import { ItemList } from '../common';

// Helpers shared by the Browse detail pages: breadcrumbs, load states, panels, paged sub-lists.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export { collectionCrumbs, run, sub0, useAll, voteItems, type Chamber, type Unwrappable } from '@congress/core/browse/details';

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

const PARTY_VAR = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' };

// One cited roll call (#4 NominationDetail "Confirmation vote"): a link to its page, the
// Yea/Nay totals, a bar of the votes by party, and on demand how each member voted.
function RollCallSummary({ vref }: { vref: VoteRef }) {
  const { skip, data, error, isLoading, tally: t, bar, total, href, title, failure } = useCitedRollCall(vref);
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3.5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <Link href={href} className="text-control font-medium">
          {title}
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
          {failure}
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
          <span role="img" aria-label={bar!.map((s) => s.label).join(', ')} className="flex h-3.5 overflow-hidden rounded-tag bg-surface-2">
            {bar!.map((s) => (
              <span key={s.k} style={{ width: `${(s.n / total) * 100}%`, background: s.party ? PARTY_VAR[s.party] : 'transparent', opacity: s.faint ? 0.35 : 1 }} />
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
  refresh,
  empty,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
  refresh?: number;
  empty: string;
}) {
  const { q, items, details, total, pageSize, paged, pagerLabels } = useSubList({ fetchPage, cfg, oldestFirst, offset, deps, refresh });
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      {/* a panel is narrow beside the page's aside, so the list takes its narrow columns (data-beside) */}
      <div data-beside className="px-4">
        <ItemList items={items} cfg={cfg} details={details} empty={empty} />
      </div>
      {paged && <Pagination offset={offset} size={pageSize} total={total} hrefFor={hrefFor} numbered={!oldestFirst} labels={pagerLabels} />}
    </>
  );
}
