'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useGetSenateVoteListQuery } from '@congress/core/store';
import { useAppDispatch } from '@congress/core/store';
import { allPages, useAsync, useNow } from '@congress/core/fetching';
import { congressStart, ordinal } from '@congress/core/format';
import { marginsSummary, nominationVotes, nomSplits, nomStages } from '@congress/core/charts/browse';
import { MarginsChart } from '../../charts/viz';
import { cx, SegmentedControl } from '@congress/ui';
import { ErrorBox, Loading } from '../../ui';
import { ChartCard, NeedsKey } from '../../page';
import { type VizProps, sub0, run } from './shared';

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

const PIPELINE_TITLE = 'Where nominations stand';

export function NominationsViz({ congress, total, showItems, clearSignal }: VizProps<NominationItem, unknown>) {
  return (
    <>
      <NeedsKey what="This chart">
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      </NeedsKey>
      <NominationMargins congress={congress} />
    </>
  );
}

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<NominationItem, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const dispatch = useAppDispatch();
  const now = useNow();
  const [loaded, setLoaded] = useState(0);
  const q = useAsync(
    (signal) =>
      allPages(
        async (offset, limit) => {
          const r = await run<G.GetNominationsByCongressApiResponse>(dispatch, api.endpoints.getNominationsByCongress.initiate({ congress, offset, limit }, sub0));
          setLoaded(offset + (r.nominations?.length || 0));
          return r;
        },
        (r) => r.nominations,
        { maxPages: 20, signal },
      ),
    [congress],
  );
  const [split, setSplit] = useState('all');
  const [picked, setPicked] = useState<string | null>(null);
  // The list's "Show this page instead" bumps clearSignal: unpick.
  const [signal, setSignal] = useState(clearSignal);
  if (signal !== clearSignal) {
    setSignal(clearSignal);
    setPicked(null);
  }

  const all = useMemo(() => q.data || [], [q.data]);
  const splits = useMemo(() => nomSplits(all), [all]);
  const current = splits.find(([k]) => k === split) || splits[0];
  const subset = all.filter(current[2]);
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const stages = nomStages(subset, today);

  const clear = () => {
    setPicked(null);
    showItems(null);
  };
  const pick = (k: string) => {
    if (picked === k) return clear();
    setPicked(k);
    const r = stages.find((x) => x.key === k)!;
    showItems(
      [...r.list].sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate))),
      `${r.n.toLocaleString()} ${r.label.toLowerCase()} · ${current[1]}`,
    );
    document.getElementById('items')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <ChartCard
      title={PIPELINE_TITLE}
      blurb="Every nomination in this Congress by its latest action; waits run from the day the Senate received it. Click a stage to list those nominations."
      legend={<span className="num text-small text-muted">{q.loading ? `Loaded ${loaded.toLocaleString()} of ${total.toLocaleString()}` : `${subset.length.toLocaleString()} nominations`}</span>}
      hideable
    >
      {q.loading ? (
        <Loading msg={`Loading ${total.toLocaleString()} nominations…`} />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <SegmentedControl
            aria-label="Group nominations by"
            className="flex-wrap self-start"
            options={splits.map(([k, n]) => [k, n] as [string, string])}
            value={current[0]}
            onChange={(k) => {
              setSplit(k);
              clear();
            }}
          />
          {/* One bar split by stage; each segment is a button that lists its nominations. */}
          <div className="flex h-9 gap-0.5 overflow-hidden rounded-control" role="group" aria-label="Nominations by stage">
            {stages
              .filter((r) => r.n)
              .map((r) => (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={picked === r.key}
                  aria-label={`${r.label}: ${r.n.toLocaleString()}`}
                  title={`${r.label}: ${r.n.toLocaleString()}`}
                  onClick={() => pick(r.key)}
                  className={cx('min-w-1 cursor-pointer border-0 p-0 transition-opacity', picked && picked !== r.key && 'opacity-35')}
                  style={{ width: `${r.share * 100}%`, background: r.color }}
                />
              ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {stages.map((r) => (
              <button
                key={r.key}
                type="button"
                aria-pressed={picked === r.key}
                disabled={!r.n}
                onClick={() => pick(r.key)}
                className={cx(
                  'flex min-h-11 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-control border-0 bg-transparent px-1.5 py-1 text-left text-small text-ink hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent md:min-h-0',
                  picked === r.key && 'bg-accent-soft',
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block size-2.5 rounded-[2px]" style={{ background: r.color }} />
                  <span className={picked === r.key ? 'font-semibold' : undefined}>{r.label}</span>
                  <span className="num text-muted">{r.n.toLocaleString()}</span>
                </span>
                {r.note && <span className="pl-4 text-muted">{r.note}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </ChartCard>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const router = useRouter();
  const now = useNow();
  const s1 = useGetSenateVoteListQuery({ congress, session: 1 });
  const s2 = useGetSenateVoteListQuery({ congress, session: 2 });
  const loading = s1.isLoading || s2.isLoading;
  const votes = useMemo(() => nominationVotes([s1.data, s2.data], congress), [s1.data, s2.data, congress]);
  const { confirmations, median: m, close } = marginsSummary(votes);

  return (
    <ChartCard
      title="How close were the votes?"
      blurb="Senate cloture and confirmation votes on nominations this Congress, by date and margin (yeas minus nays). Click a dot to open the nomination."
      legend={!loading && votes.length > 0 && <span className="num text-small text-muted">{votes.length.toLocaleString()} votes</span>}
      hideable={votes.length > 0}
    >
      {loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        s1.error && s2.error ? (
          <ErrorBox error={s1.error} />
        ) : (
          <p className="m-0 px-4 py-6 text-center text-control text-muted">No Senate votes on nominations found for the {ordinal(congress)} Congress.</p>
        )
      ) : (
        <>
          {confirmations > 0 && m != null && (
            <p className="m-0 text-control">
              <span className="num">{confirmations.toLocaleString()}</span> confirmation votes · median margin{' '}
              <b className="num">
                {m > 0 ? '+' : ''}
                {m}
              </b>{' '}
              · <b className="num">{close.toLocaleString()}</b> decided by 10 votes or fewer
            </p>
          )}
          <MarginsChart votes={votes} start={congressStart(congress)} end={Math.min(now, congressStart(congress + 1))} onSelect={(i) => router.push(votes[i].href)} />
        </>
      )}
    </ChartCard>
  );
}
