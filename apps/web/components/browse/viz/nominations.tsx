'use client';

import { useRouter } from 'next/navigation';
import type * as G from '@congress/api/generated';
import { NOMINATION_PIPELINE, useNominationMargins, useNominationPipeline } from '@congress/core/browse/viz';
import { useDemoKey } from '@congress/core/store';
import { MarginsChart } from '../../charts/viz';
import { toError } from '@congress/core/fetching';
import { BarList, Button, ErrorBox as ErrorMessage, SegmentedControl } from '@congress/ui';
import { DataTableToggle } from '../../charts/core';
import { Loading } from '../../ui';
import { KeyRequired } from '../../page';
import { ChartSection, type VizProps } from './shared';

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

export function NominationsViz({ congress, total, showItems, clearSignal }: VizProps<NominationItem, unknown>) {
  const demoKey = useDemoKey();
  return (
    <>
      {/* The stages read every nomination, which the demo key can't: they don't load at all. */}
      {demoKey ? (
        <ChartSection {...NOMINATION_PIPELINE}>
          <KeyRequired />
        </ChartSection>
      ) : (
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      )}
      <NominationMargins congress={congress} />
    </>
  );
}

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<NominationItem, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const v = useNominationPipeline({ congress, total, showItems, clearSignal });
  const { q, picked } = v;
  const pick = (k: string) => {
    if (v.pick(k)) document.getElementById('items')?.scrollIntoView({ block: 'start' });
  };

  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!q.error && !v.empty && v.legend} hideable={!v.empty}>
      {q.loading ? (
        <Loading msg={v.loadingMsg} />
      ) : q.error ? (
        <ErrorMessage action={<Button onPress={v.retry}>Try again</Button>}>{toError(q.error).message}</ErrorMessage>
      ) : v.empty ? (
        <p className="m-0 text-muted">{v.empty}</p>
      ) : (
        <>
          <SegmentedControl aria-label="Group nominations by" className="flex-wrap self-start" options={v.splits} value={v.split} onChange={v.setSplit} />
          {/* Choosing a stage lists its nominations below; choosing it again puts the page back. */}
          <BarList label="Nominations by stage" className="max-w-180" items={v.bars} selected={picked} onSelect={(id) => pick(id ?? picked!)} />
          <div>
            <DataTableToggle table={v.table} />
          </div>
        </>
      )}
    </ChartSection>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const router = useRouter();
  const v = useNominationMargins({ congress });
  const { votes, median: m } = v;
  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!v.loading && votes.length > 0 && `${votes.length.toLocaleString()} votes`} hideable={votes.length > 0}>
      {v.loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        v.error ? (
          <ErrorMessage action={<Button onPress={v.retry}>Try again</Button>}>{toError(v.error).message}</ErrorMessage>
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
    </ChartSection>
  );
}
