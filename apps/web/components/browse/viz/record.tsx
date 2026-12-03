'use client';

import { useRouter } from 'next/navigation';
import type * as G from '@congress/api/generated';
import { pageNum, recordPages } from '@congress/core/browse/record';
import { useRecordViz } from '@congress/core/browse/viz';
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
  const v = useRecordViz({ details });
  return (
    <ChartCard hideable title={v.title} blurb={v.blurb}>
      <NeedsKey>{v.list.length ? <RecordChart issues={v.bars} onSelect={(i) => router.push(v.list[i].href)} /> : <Loading msg="Loading issues…" />}</NeedsKey>
    </ChartCard>
  );
}
