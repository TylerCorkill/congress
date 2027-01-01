'use client';

import { useRouter } from 'next/navigation';
import type * as G from '@congress/api/generated';
import { useTrack } from '@congress/core/analytics';
import { NOMINATION_PIPELINE, useNominationMargins, useNominationPipeline } from '@congress/core/browse/viz';
import { useDemoKey } from '@congress/core/store';
import { MarginsChart } from '../../charts/viz';
import { toError } from '@congress/core/fetching';
import { BarList, Button, ErrorBox as ErrorMessage, RadioGroup, Select } from '@congress/ui';
import { DataTableToggle } from '../../charts/core';
import { Loading } from '../../ui';
import { KeyRequired } from '../../page';
import { Held } from '../../keepFocus';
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
  const track = useTrack();
  // Its bars are buttons, not SceneSvg's marks, so this sends the chart event itself.
  const pick = (k: string) => {
    track('chart', { chart: 'nomination-stages', action: 'open' });
    if (v.pick(k)) document.getElementById('items')?.scrollIntoView({ block: 'start' });
  };

  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!q.error && !v.empty && v.legend} hideable={!v.empty}>
      {/* "Try again" goes while the stages load. */}
      <Held className="gap-3.5">
        {(keep) =>
          q.loading ? (
            <Loading msg={v.loadingMsg} />
          ) : q.error ? (
            <ErrorMessage action={<Button onPress={keep(v.retry)}>Try again</Button>}>{toError(q.error).message}</ErrorMessage>
          ) : v.empty ? (
            <p className="m-0 text-muted">{v.empty}</p>
          ) : (
            <>
              {v.splits.length > 3 ? (
                <Select label="Group nominations by" className="max-w-100" options={v.splits.map(([id, label]) => ({ id, label }))} value={v.split} onChange={v.setSplit} />
              ) : (
                <RadioGroup label="Group nominations by" options={v.splits} value={v.split} onChange={v.setSplit} />
              )}
              {/* Choosing a stage lists its nominations below; choosing it again puts the page back. */}
              <BarList label="Nominations by stage" className="max-w-180" items={v.bars} selected={picked} onSelect={(id) => pick(id ?? picked!)} />
              <div>
                <DataTableToggle name="nomination-stages" table={v.table} />
              </div>
            </>
          )
        }
      </Held>
    </ChartSection>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const router = useRouter();
  const v = useNominationMargins({ congress });
  const { votes } = v;
  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!v.loading && votes.length > 0 && v.count} hideable={votes.length > 0}>
      <Held className="gap-3.5">
        {(keep) => {
          const again = (
            <Button onPress={keep(v.retry)} isDisabled={v.retrying}>
              Try again
            </Button>
          );
          return v.loading ? (
            <Loading msg="Loading Senate votes…" />
          ) : v.error ? (
            <ErrorMessage action={again}>{toError(v.error).message}</ErrorMessage>
          ) : (
            <>
              {v.missing && <ErrorMessage action={again}>{v.missing}</ErrorMessage>}
              {votes.length ? (
                <>
                  {v.summary && <p className="m-0 text-small">{v.summary}</p>}
                  <MarginsChart votes={votes} start={v.start} end={v.end} onSelect={(i) => router.push(votes[i].href)} />
                </>
              ) : (
                !v.missing && <p className="m-0 px-4 py-6 text-center text-small text-muted">{v.empty}</p>
              )}
            </>
          );
        }}
      </Held>
    </ChartSection>
  );
}
