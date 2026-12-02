'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { trackBill, untrack, watchId } from '@/store/watchlistSlice';
import { fmtDate, label, lc } from '@/lib/format';
import { billHref } from '@/lib/routes';
import { stageFromLatest } from '@/lib/status';
import { ToggleButton, Tooltip } from '@congress/ui';
import { StagePill } from './ui';

// ☆ Track / ★ Tracking. Compact = icon only (list rows).
export function TrackButton({ congress, type, number, compact = false }: { congress: number | string; type: string; number: string | number; compact?: boolean }) {
  const dispatch = useAppDispatch();
  const id = watchId(congress, type, number);
  const on = useAppSelector((s) => s.watchlist.bills.some((b) => watchId(b.congress, b.type, b.number) === id));
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (on) return void dispatch(untrack(id));
    setBusy(true);
    try {
      await dispatch(trackBill({ congress: Number(congress), type: lc(type), number: String(number) })).unwrap();
    } catch (err) {
      alert(`Could not update watchlist: ${err instanceof Error ? err.message : (err as { message?: string })?.message || err}`);
    } finally {
      setBusy(false);
    }
  };
  const star = on ? '★' : '☆';
  if (compact) {
    return (
      <Tooltip content={on ? 'Stop tracking' : 'Track this bill'}>
        <ToggleButton variant="icon" aria-label="Track this bill" isSelected={on} isDisabled={busy} onChange={toggle}>
          <span aria-hidden="true">{star}</span>
        </ToggleButton>
      </Tooltip>
    );
  }
  return (
    <ToggleButton isSelected={on} isDisabled={busy} onChange={toggle}>
      {star} {on ? 'Tracking' : 'Track bill'}
    </ToggleButton>
  );
}

// Supporters = sponsor + active cosponsors. undefined = still counting, null = unavailable.
export function SupportersChip({ n }: { n: number | null | undefined }) {
  if (n === undefined)
    return (
      <span className="inline-flex min-w-[52px] justify-end text-small text-muted" title="Counting supporters…">
        …
      </span>
    );
  const text = n == null ? 'Supporter count unavailable' : `${n} supporter${n === 1 ? '' : 's'}: sponsor + ${Math.max(0, n - 1)} cosponsor${n === 2 ? '' : 's'}`;
  return (
    <span className="inline-flex min-w-[52px] items-center justify-end gap-1 text-small font-semibold whitespace-nowrap tabular-nums" title={text} aria-label={text}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="h-[13px] w-[13px] fill-none stroke-muted stroke-[1.6]">
        <circle cx="8" cy="5" r="3" />
        <path d="M2.5 14c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
      </svg>
      {n == null ? '–' : n.toLocaleString()}
    </span>
  );
}

type BillLike = {
  congress?: number;
  type?: string;
  number?: string;
  title?: string;
  latestAction?: { actionDate?: string; text?: string };
  laws?: unknown[];
};

export function BillRow({ b, supporters, showSupporters = false }: { b: BillLike; supporters?: number | null; showSupporters?: boolean }) {
  const type = lc(b.type);
  const stage = b.laws?.length ? 'Law' : stageFromLatest(b.latestAction);
  const href = billHref(b.congress, type, b.number);
  return (
    <li className="bill-item">
      <Link className="bill-num" href={href}>
        {label(type, b.number)}
      </Link>
      <div>
        <Link className="bill-title" href={href}>
          {b.title}
        </Link>
        {b.latestAction && (
          <div className="mt-[3px] text-small text-muted">
            <b>{fmtDate(b.latestAction.actionDate)}</b> · {b.latestAction.text}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {showSupporters && <SupportersChip n={supporters} />}
        <StagePill stage={stage} />
        {b.congress && b.number && <TrackButton congress={b.congress} type={type} number={b.number} compact />}
      </div>
    </li>
  );
}
