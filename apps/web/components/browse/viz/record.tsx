'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import type * as G from '@congress/api/generated';
import { useDemoKey } from '@/store/hooks';
import { useThrottled } from '@/lib/fetching';
import { longDay } from '@/lib/format';
import { RECORD_SECTIONS, RecordChart, type RecordPages } from '../../charts/viz';
import { TipTable } from '../../charts/core';
import { Loading } from '../../ui';
import { type VizProps, VizCard, NeedKey } from './shared';

// ---------- Congressional Record: pages per issue ----------

type DailyItem = NonNullable<G.GetDailyCongressionalRecordsApiResponse['dailyCongressionalRecord']>[number];
type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;
type Issue = NonNullable<IssueDetail['issue']>;

const pageNum = (p: unknown) => Number(String(p || '').replace(/^\D+/, '')) || 0;
export function recordPages(issue: Issue): RecordPages {
  const pages: RecordPages = { senate: 0, house: 0, ext: 0, digest: 0 };
  for (const s of issue?.fullIssue?.sections || []) {
    const name = String(s.name || '');
    const k = /senate/i.test(name) ? 'senate' : /house/i.test(name) ? 'house' : /extension/i.test(name) ? 'ext' : /digest/i.test(name) ? 'digest' : null;
    if (k && s.startPage && s.endPage) pages[k] += Math.max(1, pageNum(s.endPage) - pageNum(s.startPage) + 1);
  }
  return pages;
}

export function RecordViz({ details }: VizProps<DailyItem, IssueDetail>) {
  const router = useRouter();
  const demoKey = useDemoKey();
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
    <VizCard
      title="Pages per issue"
      blurb="How long each issue on this page ran, by section. A long Senate section usually means a floor fight; a long House section, a big vote series. Click a bar to open the issue."
    >
      {demoKey ? (
        <NeedKey />
      ) : list.length ? (
        <RecordChart issues={list.map((x) => x.bar)} onSelect={(i) => router.push(list[i].href)} />
      ) : (
        <Loading msg="Loading issues…" />
      )}
    </VizCard>
  );
}
