'use client';

import type { ReactNode } from 'react';
import { ordinal } from '@congress/core/format';
import { areaCounts, congressBuckets, monthBuckets, reachRows, type FPItem } from '@congress/core/fingerprint';
import { BarRows, CongressBars, MonthBars, Treemap, type Tile } from '../charts/viz';

// The legislative fingerprint's pieces, shared by a member's page and the group pages
// (/fingerprint/{congress}): sponsored bills by policy area (treemap), where they stand,
// and how many were introduced each month (or each Congress, for a member's whole career).
// The counting is in @congress/core/fingerprint; this file draws it.

export { areaOf, itemOf, PASSED, REACH, reachOf, type FPItem } from '@congress/core/fingerprint';

const pctOf = (n: number, total: number) => `${Math.round((n / Math.max(1, total)) * 100)}%`;

export function areaTiles(items: FPItem[], { split = false, scopeNote }: { split?: boolean; scopeNote: string }): Tile[] {
  return areaCounts(items).map(([name, c]) => ({
    key: name,
    name,
    n: c.n,
    split: split ? { D: c.D, R: c.R, I: c.I } : undefined,
    tip: (
      <>
        <b>{name}</b>
        <div>
          {c.n.toLocaleString()} bill{c.n === 1 ? '' : 's'} · {pctOf(c.n, items.length)} of {scopeNote}
        </div>
        {split && (
          <div>
            D {c.D.toLocaleString()} · R {c.R.toLocaleString()}
            {c.I ? ` · I ${c.I.toLocaleString()}` : ''}
          </div>
        )}
        <div className="muted">Click to list them</div>
      </>
    ),
  }));
}

// The treemap, then "Where they stand" and "Introduced per month" side by side. With
// congress null (a member's whole career), the time chart has one bar per Congress instead,
// and onCongress makes those bars pick that Congress.
export function FingerprintCharts({
  items,
  congress,
  now,
  picked,
  onPick,
  split = false,
  height,
  scopeNote = `this Congress’s`,
  extra,
  onCongress,
}: {
  items: FPItem[];
  congress: number | null;
  now: number;
  picked: string | null;
  onPick: (area: string) => void;
  /** Mixed-party scopes: a D/R/I strip in each tile. */
  split?: boolean;
  height?: number;
  /** What a tile's share is of, in its tooltip. */
  scopeNote?: string;
  extra?: ReactNode;
  onCongress?: (congress: number) => void;
}) {
  return (
    <>
      <Treemap tiles={areaTiles(items, { split, scopeNote })} selected={picked} onPick={onPick} height={height} label={`Bills by policy area, ${congress == null ? 'all congresses' : `${ordinal(congress)} Congress`}`} />
      {extra}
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
    </>
  );
}
