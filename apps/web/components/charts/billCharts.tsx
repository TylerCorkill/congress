'use client';

import {
  AMENDMENT_LEGEND,
  progressScene,
  progressTable,
  supportLegend,
  supportScene,
  supportTable,
  voteLegend,
  voteScene,
  voteTable,
  type ProgressProps,
  type SupportProps,
  type VoteChartRow,
} from '@congress/core/charts/bill';
import { ChartFrame, Legend, legendOf } from './core';
import { SceneSvg } from './draw';

// The bill page's charts (geometry in @congress/core/charts/bill):
//   ProgressChart: stage-by-stage progress, every action, and amendments per day
//   SupportChart:  sponsor + cosponsors by party over time (step lines)
//   VoteChart:     share of each party voting Yes on each roll call

export { OUTCOMES, type AmendmentMark, type DayActions, type Outcome, type ProgressRow, type SupportEvent, type VoteChartRow } from '@congress/core/charts/bill';

export const AmendmentLegend = () => <Legend items={legendOf(AMENDMENT_LEGEND)} />;

export function ProgressChart(props: ProgressProps) {
  return <ChartFrame name="bill-progress" draw={(w) => <SceneSvg name="bill-progress" scene={progressScene(props, w)} />} table={() => progressTable(props)} />;
}

export function SupportChart(props: SupportProps) {
  if (!props.events.length) return null;
  return (
    <>
      <Legend items={legendOf(supportLegend(props))} />
      <ChartFrame
        name="bill-support"
        draw={(w) => {
          const scene = supportScene(props, w);
          return scene && <SceneSvg name="bill-support" scene={scene} />;
        }}
        table={() => supportTable(props)}
      />
    </>
  );
}

export function VoteChart({ votes, onSelect }: { votes: VoteChartRow[]; onSelect: (i: number) => void }) {
  return (
    <>
      <Legend items={legendOf(voteLegend({ votes }))} />
      <ChartFrame name="bill-votes" draw={(w) => <SceneSvg name="bill-votes" scene={voteScene({ votes }, w)} onPick={onSelect} />} table={() => voteTable({ votes })} />
    </>
  );
}
