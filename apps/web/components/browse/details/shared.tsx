'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import type { AppDispatch } from '@congress/core/store';
import { day, join, safeUrl, uniqBy } from '@congress/core/format';
import { useCitedRollCall, useSubList } from '@congress/core/browse/details';
import type { RowConfig } from '@congress/core/browse/rows';
import type { VoteRef } from '@congress/core/votes';
import { linkCitations } from '@/lib/citations';
import { toError } from '@congress/core/fetching';
import { ActionList, Button, LoadingRows, Notice, Pager, PartyVoteTable, RecordHero, RecordSection, VoteTotals } from '@congress/ui';
import { Empty } from '../../ui';
import { VoteBreakdown } from '../../votes';
import { VoteBody } from '../../views/votes/parts';
import { ItemList } from '../common';
import { Held, useKeptFocus, useLandFocus, type Keep } from '../../keepFocus';
import { KeptRecord } from '../../refreshFailed';

// Helpers shared by the Browse detail pages: breadcrumbs, load states, panels, paged sub-lists.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export { collectionCrumbs, run, sub0, useAll, type Chamber, type Unwrappable } from '@congress/core/browse/details';

const retryButton = (onRetry?: () => void) => onRetry && <Button onPress={onRetry}>Try again</Button>;

// A request that failed, with a way to try it again when there is one.
function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Notice urgent action={retryButton(onRetry)}>
      {toError(error).message}
    </Notice>
  );
}

// Loading / error wrapper for the main record of a detail page.
export function Main<T>({
  q,
  title,
  msg,
  notFound,
  children,
}: {
  q: { data?: T; error?: unknown; isLoading: boolean; isFetching?: boolean; refetch?: () => unknown };
  /** The h1 while there is no record; by default the kind of record `notFound` names. */
  title?: string;
  msg: string;
  notFound: string;
  children: (d: T) => ReactNode;
}) {
  const keep = useLandFocus(q.isLoading || !!q.isFetching);
  if (!q.isLoading && q.data)
    return (
      <KeptRecord error={q.error} onRetry={q.refetch && (() => void q.refetch!())}>
        {children(q.data)}
      </KeptRecord>
    );
  const kind = /^(.+) not found\.$/.exec(notFound)?.[1];
  return (
    <>
      <RecordHero title={title ?? kind ?? 'Record'} />
      <VoteBody>
        {q.isLoading ? <Notice>{msg}</Notice> : q.error ? <Failed error={q.error} onRetry={q.refetch && keep(() => void q.refetch!())} /> : <Notice urgent>{notFound}</Notice>}
      </VoteBody>
    </>
  );
}

// A section under a rule, for lists (Nominees, Amendments, Text).
export function ListPanel({ title, aside, children, id }: { title: string; aside?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <div id={id} className="min-w-0 border-t border-line-strong pt-5">
      <RecordSection title={title}>
        {aside ? <div className="text-small text-muted">{aside}</div> : null}
        <div className="min-w-0">{children}</div>
      </RecordSection>
    </div>
  );
}

// A panel's body while its sub-list loads or after it failed.
export function PanelState({ state, onRetry, children }: { state: { loading: boolean; error?: unknown }; onRetry?: () => void; children: (keep: Keep) => ReactNode }) {
  return <Held>{(keep) => (state.loading ? <LoadingRows label="Loading…" /> : state.error ? <Failed error={state.error} onRetry={onRetry && keep(onRetry)} /> : children(keep))}</Held>;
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
// "H.R. 12") linked in-app, newest first as the API gives them. Under each, muted: the
// time, kind, committee and source.
export function ActionsPanel({ state, congress, title = 'Actions', onRetry }: { state: { data?: ActionItem[] | null; loading: boolean; error?: unknown }; congress: number; title?: string; onRetry?: () => void }) {
  const list = useMemo(() => uniqBy(state.data || [], (a) => `${a.actionDate}|${a.text}`), [state.data]);
  return (
    <ListPanel title={title} aside={!!list.length && <span className="num">{`${list.length.toLocaleString()} ${list.length === 1 ? 'action' : 'actions'}`}</span>}>
      <PanelState state={state} onRetry={onRetry}>
        {() =>
          list.length ? (
            <ActionList
              actions={list.map((a) => ({
                date: day(a.actionDate),
                text: linkCitations(a.text, congress, a.actionDate),
                meta: join(a.actionTime?.slice(0, 5), a.type, a.committee?.name, a.sourceSystem?.name) || undefined,
              }))}
            />
          ) : (
            <Empty>No actions recorded.</Empty>
          )
        }
      </PanelState>
    </ListPanel>
  );
}

// ---------- roll calls cited by a record ----------

// One cited roll call: a link to its page, the Yes and No totals, the party table and, on
// request, how each member voted.
function RollCallSummary({ vref }: { vref: VoteRef }) {
  const { skip, data, error, isLoading, tally, parties, neither, href, title, failure, retry } = useCitedRollCall(vref);
  const [open, setOpen] = useState(false);
  const { ref, keep } = useKeptFocus<HTMLDivElement>();
  // A roll call with no members could not be read: its zeros would say no one voted.
  const read = !error && !!data?.members.length;
  return (
    <div ref={ref} tabIndex={-1} className="flex min-w-0 flex-col gap-4 border-t border-line pt-5 first:border-t-0 first:pt-0 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent">
      <h3 className="m-0 font-serif text-item">
        <Link href={href} className="underline underline-offset-4">
          {title}
        </Link>
      </h3>
      {(vref.label || (read && data.question)) && <p className="m-0 text-small text-muted">{vref.label || data!.question}</p>}
      {skip ? (
        <p className="m-0 text-small text-muted">The tally needs a congress.gov API key.</p>
      ) : isLoading ? (
        <LoadingRows label="Loading the roll call…" />
      ) : !read ? (
        <Notice urgent action={retryButton(retry && keep(retry))}>
          {failure}
          {safeUrl(vref.url) && (
            <>
              {' '}
              <a href={vref.url} target="_blank" rel="noopener">
                Open the official roll call ↗
              </a>
            </>
          )}
        </Notice>
      ) : (
        <>
          {(data.result || neither) && <p className="m-0 text-small text-muted">{[data.result && `${data.result.replace(/\.$/, '')}.`, neither].filter(Boolean).join(' ')}</p>}
          {/* A quorum call or a Speaker election has no yes or no. */}
          {!!(tally!.all.Yes || tally!.all.No) && <VoteTotals yes={tally!.all.Yes} no={tally!.all.No} />}
          {parties.some((p) => p.yes || p.no || p.present) && <PartyVoteTable parties={parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />}
          <Button variant="quiet" className="-mx-2 self-start" onPress={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Hide how each member voted' : 'How each member voted'}
          </Button>
          {open && <VoteBreakdown data={data} />}
          {safeUrl(data.source) && (
            <a href={data.source} target="_blank" rel="noopener" className="self-start text-small underline underline-offset-4">
              Official roll call ↗
            </a>
          )}
        </>
      )}
    </div>
  );
}

// The roll calls a record's actions cite; nothing while there are none.
export function RollCallsPanel({ title, refs, loading, note }: { title: string; refs: VoteRef[]; loading: boolean; note?: string }) {
  if (!loading && !refs.length) return null;
  return (
    <RecordSection title={title} note={note}>
      {loading ? <LoadingRows label="Loading the roll calls…" /> : <div className="flex min-w-0 flex-col gap-5">{refs.map((v) => <RollCallSummary key={`${v.chamber}-${v.session}-${v.roll}`} vref={v} />)}</div>}
    </RecordSection>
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
  past,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
  refresh?: number;
  empty: string;
  /** For a list that is its section's whole body: with no rows, a plain line at the left rather
   *  than the centred one, saying this when the offset is past the last row and `empty` otherwise. */
  past?: string;
}) {
  // "Try again" loads the page again, like a refresh.
  const [retries, setRetries] = useState(0);
  const { q, items, details, total, pageSize, pagerLabels } = useSubList({ fetchPage, cfg, oldestFirst, offset, deps, refresh: (refresh ?? 0) + retries });
  return (
    <Held moved={offset}>
      {(keep) =>
        q.loading ? (
          <LoadingRows label="Loading…" />
        ) : q.error ? (
          <Failed error={q.error} onRetry={keep(() => setRetries((n) => n + 1))} />
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            {/* a panel is narrow beside the page's aside, so the list takes its narrow columns (data-beside) */}
            {past && !items.length ? (
              <p className="m-0 text-muted">{total ? past : empty}</p>
            ) : (
              <div data-beside>
                <ItemList items={items} cfg={cfg} details={details} empty={empty} />
              </div>
            )}
            {/* draws nothing for a single page; past the last one it leads back */}
            <Pager offset={offset} size={pageSize} total={total} hrefFor={hrefFor} labels={pagerLabels} />
          </div>
        )
      }
    </Held>
  );
}
