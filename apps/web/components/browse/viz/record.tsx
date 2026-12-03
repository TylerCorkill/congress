'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import type * as G from '@congress/api/generated';
import { useThrottled } from '@congress/core/fetching';
import { longDay } from '@congress/core/format';
import { pageNum, recordPages } from '@congress/core/browse/record';
import { RECORD_SECTIONS, RecordChart } from '../../charts/viz';
import { TipTable } from '../../charts/core';
import { Loading } from '../../ui';
import { ChartCard, NeedsKey } from '../../page';
import { type VizProps } from './shared';

// ---------- Congressional Record: pages per issue ----------

type DailyItem = NonNullable<G.GetDailyCongressionalRecordsApiResponse['dailyCongressionalRecord']>[number];
type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;

export { pageNum, recordPages };

export function RecordViz({ details }: VizProps<DailyItem, IssueDetail>) {
  const router = useRouter();
  const list = useThrottled(
    useMemo(() => {
      const issues = new Map<string, { date: string; href: string; bar: Parameters<typeof RecordChart>[0]['issues'][number] }>();
      for (const d of details.values()) {
        const r = d?.issue;
        if (!r) continue;
        const pages = recordPages(r);
        const total = Object.values(pages).reduce((a, b) => a + b, 0);
        const date = String(r.issueDate).slice(0, 10);
        issues.set(`${r.volumeNumber}-${r.issueNumber}`, {
          date,
          href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
          bar: {
            label: `No. ${r.issueNumber}`,
            short: new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
            pages,
            tip: (
              <>
                <b>{longDay(r.issueDate)}</b>
                <div>
                  Vol. {r.volumeNumber}, No. {r.issueNumber} · {total} pages
                </div>
                <TipTable rows={RECORD_SECTIONS.filter(([k]) => pages[k]).map(([k, n, c]) => [c, n, pages[k]])} />
                <div className="muted">Click to open the issue</div>
              </>
            ),
          },
        });
      }
      return [...issues.values()].sort((a, b) => a.date.localeCompare(b.date));
    }, [details]),
  );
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
