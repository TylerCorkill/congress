'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import type * as G from '@congress/api/generated';
import { useThrottled } from '@congress/core/fetching';
import { pageNum, recordPages } from '@congress/core/browse/record';
import { recordIssues } from '@congress/core/charts/browse';
import { RecordChart } from '../../charts/viz';
import { Loading } from '../../ui';
import { ChartCard, NeedsKey } from '../../page';
import { type VizProps } from './shared';

// ---------- Congressional Record: pages per issue ----------

type DailyItem = NonNullable<G.GetDailyCongressionalRecordsApiResponse['dailyCongressionalRecord']>[number];
type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;

export { pageNum, recordPages };

export function RecordViz({ details }: VizProps<DailyItem, IssueDetail>) {
  const router = useRouter();
  const list = useThrottled(useMemo(() => recordIssues(details.values()), [details]));
  return (
    <ChartCard
      hideable
      title="Pages per issue"
      blurb="How long each issue on this page ran, by section. A long Senate section usually means a floor fight; a long House section, a big vote series. Click a bar to open the issue."
    >
      <NeedsKey>{list.length ? <RecordChart issues={list.map((x) => x.bar)} onSelect={(i) => router.push(list[i].href)} /> : <Loading msg="Loading issues…" />}</NeedsKey>
    </ChartCard>
  );
}
