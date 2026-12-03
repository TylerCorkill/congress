'use client';

import type { ReactNode } from 'react';
import type { SponsoredItem } from '@congress/api/types';
import { congressFirstYear, ordinal, type PartyKey } from '@congress/core/format';
import { stageFromLatest, type Stage } from '@congress/core/status';
import { BarRows, CongressBars, MonthBars, Treemap, type Tile } from '../charts/viz';

// The legislative fingerprint's pieces, shared by a member's page and the group pages
// (/fingerprint/{congress}): sponsored bills by policy area (treemap), where they stand,
// and how many were introduced each month (or each Congress, for a member's whole career).

// One bill, as the fingerprint counts it.
export type FPItem = { area: string; stage: Stage; introduced: string; party?: PartyKey; congress?: number };

// Where a bill stands, grouped for "Where they stand".
export const REACH: [key: string, label: string, color: string][] = [
  ['Law', 'Became law', 'var(--success)'],
  ['To President', 'Sent to the President', 'var(--c-I)'],
  ['Passed', 'Passed a chamber', 'var(--accent)'],
  ['Committee', 'In committee', 'var(--c-other)'],
  ['Introduced', 'Introduced only', 'var(--c-other)'],
  ['Stopped', 'Vetoed or failed', 'var(--c-fail)'],
];
export const reachOf = (stage: Stage) =>
  stage === 'Passed House' || stage === 'Passed Senate' ? 'Passed' : stage === 'Vetoed' || stage === 'Failed' ? 'Stopped' : stage;
// Passed at least one chamber (the totals' "Passed a chamber" is these three groups).
export const PASSED = new Set(['Law', 'To President', 'Passed']);

export const areaOf = (b: SponsoredItem) => b.policyArea?.name || 'No policy area yet';
export const itemOf = (b: SponsoredItem): FPItem => ({ area: areaOf(b), stage: stageFromLatest(b.latestAction), introduced: String(b.introducedDate || ''), congress: b.congress ?? undefined });

// Counts by policy area, largest first, with the party split when asked for.
export function areaCounts(items: FPItem[]) {
  const m = new Map<string, { n: number; D: number; R: number; I: number }>();
  for (const b of items) {
    const c = m.get(b.area) || { n: 0, D: 0, R: 0, I: 0 };
    c.n++;
    if (b.party) c[b.party]++;
    m.set(b.area, c);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
}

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

// Bills introduced in each month of the Congress, up to now.
export function monthBuckets(items: FPItem[], congress: number, now: number) {
  const first = congressFirstYear(congress);
  const months = Array.from({ length: 24 }, (_, i) => ({ t: Date.UTC(first + Math.floor(i / 12), i % 12, 1), n: 0 }));
  for (const b of items) {
    const i = (Number(b.introduced.slice(0, 4)) - first) * 12 + Number(b.introduced.slice(5, 7)) - 1;
    if (months[i]) months[i].n++;
  }
  return months.slice(0, months.findLastIndex((m) => m.t <= now) + 1);
}

// Bills introduced in each Congress, oldest to newest, with every Congress in the span (so
// gaps in service show as empty slots).
export function congressBuckets(items: FPItem[]) {
  const per = new Map<number, number>();
  for (const b of items) if (b.congress) per.set(b.congress, (per.get(b.congress) || 0) + 1);
  if (!per.size) return [];
  const lo = Math.min(...per.keys());
  const hi = Math.max(...per.keys());
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ congress: lo + i, n: per.get(lo + i) || 0 }));
}

export function reachRows(items: FPItem[], keepEmpty = false) {
  const counts = new Map<string, number>();
  for (const b of items) counts.set(reachOf(b.stage), (counts.get(reachOf(b.stage)) || 0) + 1);
  return REACH.map(([key, label, color]) => ({ key, label, color, n: counts.get(key) || 0 })).filter((r) => keepEmpty || r.n || ['Law', 'Passed'].includes(r.key));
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
