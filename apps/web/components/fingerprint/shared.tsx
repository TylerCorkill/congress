'use client';

import { congressBuckets, monthBuckets, reachRows, type FPItem } from '@congress/core/fingerprint';
import { BarRows, CongressBars, MonthBars } from '../charts/viz';

// The legislative fingerprint's pieces, shared by a member's page and the group pages
// (/fingerprint/{congress}): where sponsored bills stand, and how many were introduced
// each month (or each Congress, for a member's whole career).
// The counting is in @congress/core/fingerprint; this file draws it.

export { areaOf, itemOf, PASSED, REACH, reachOf, type FPItem } from '@congress/core/fingerprint';

// "Where they stand" and the bills over time, side by side: under the subject bars on
// a member's page. With congress null (a member's whole career), the time chart has one bar
// per Congress instead, and onCongress makes those bars pick that Congress.
export function StandingCharts({ items, congress, now, onCongress }: { items: FPItem[]; congress: number | null; now: number; onCongress?: (congress: number) => void }) {
  return (
    <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="font-sans text-control font-semibold">Where they stand</h3>
        <BarRows rows={reachRows(items)} max={items.length} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {congress == null ? (
          <>
            <h3 className="font-sans text-control font-semibold">Introduced per Congress</h3>
            <CongressBars rows={congressBuckets(items)} onPick={onCongress} />
          </>
        ) : (
          <>
            <h3 className="font-sans text-control font-semibold">Introduced per month</h3>
            <MonthBars months={monthBuckets(items, congress, now)} />
          </>
        )}
      </div>
    </div>
  );
}
