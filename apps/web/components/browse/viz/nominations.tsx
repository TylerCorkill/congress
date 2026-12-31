'use client';

import { useRouter } from 'next/navigation';
import type * as G from '@congress/api/generated';
import { useTrack } from '@congress/core/analytics';
import { useNominationMargins, useNominationPipeline } from '@congress/core/browse/viz';
import { MarginsChart } from '../../charts/viz';
import { cx, SegmentedControl } from '@congress/ui';
import { ErrorBox, Loading } from '../../ui';
import { ChartCard, NeedsKey } from '../../page';
import { type VizProps } from './shared';

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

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
  const v = useNominationPipeline({ congress, total, showItems, clearSignal });
  const track = useTrack();
  const { q, stages, picked } = v;
  // Its marks are plain buttons, not SceneSvg's, so this sends the chart event itself.
  const pick = (k: string) => {
    track('chart', { chart: 'nomination-stages', action: 'open' });
    if (v.pick(k)) document.getElementById('items')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <ChartCard title={v.title} blurb={v.blurb} legend={<span className="num text-small text-muted">{v.legend}</span>} hideable>
      {q.loading ? (
        <Loading msg={v.loadingMsg} />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <SegmentedControl aria-label="Group nominations by" className="flex-wrap self-start" options={v.splits} value={v.split} onChange={v.setSplit} />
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
  const v = useNominationMargins({ congress });
  const { votes, median: m } = v;
  return (
    <ChartCard
      title={v.title}
      blurb={v.blurb}
      legend={!v.loading && votes.length > 0 && <span className="num text-small text-muted">{votes.length.toLocaleString()} votes</span>}
      hideable={votes.length > 0}
    >
      {v.loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        v.error ? (
          <ErrorBox error={v.error} />
        ) : (
          <p className="m-0 px-4 py-6 text-center text-control text-muted">{v.empty}</p>
        )
      ) : (
        <>
          {v.confirmations > 0 && m != null && (
            <p className="m-0 text-control">
              <span className="num">{v.confirmations.toLocaleString()}</span> confirmation votes · median margin{' '}
              <b className="num">
                {m > 0 ? '+' : ''}
                {m}
              </b>{' '}
              · <b className="num">{v.close.toLocaleString()}</b> decided by 10 votes or fewer
            </p>
          )}
          <MarginsChart votes={votes} start={v.start} end={v.end} onSelect={(i) => router.push(votes[i].href)} />
        </>
      )}
    </ChartCard>
  );
}
