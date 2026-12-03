'use client';

import Link from 'next/link';
import { Party, Pill, type PillTone } from '@congress/ui';
import { fmtDate, label, lc } from '@congress/core/format';
import { billHref, memberHref } from '@congress/core/routes';
import { stageClass, stageFromLatest } from '@congress/core/status';

// Bill pieces shared by the Bills list, the bill page, search and member pages.

// Stage names as the #4 designs show them.
const STAGE_TEXT: Record<string, string> = { Committee: 'In committee', Law: 'Became law' };
export const stageText = (stage: string) => STAGE_TEXT[stage] ?? stage;
export const BillStage = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stageText(stage)}</Pill>;

// A sponsor as the API gives it: fullName "Rep. DeFazio, Peter A. [D-OR-4]".
export type SponsorLike = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; party?: string; state?: string; district?: number | string | null };
export const sponsorName = (s: SponsorLike) => (s.fullName ? s.fullName.replace(/\s*\[.*\]$/, '') : [s.firstName, s.lastName].filter(Boolean).join(' '));
// "D-OR-4", "R-TX", or what the bracket in fullName says.
export function sponsorTag(s: SponsorLike): string {
  if (s.party && s.state) return [s.party, s.state, s.district || null].filter(Boolean).join('-');
  return s.fullName?.match(/\[(.*)\]$/)?.[1] ?? s.party ?? '';
}
// Sponsor name (a member link) and party tag.
export function SponsorLine({ s, link = true }: { s: SponsorLike; link?: boolean }) {
  const name = sponsorName(s);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {link && s.bioguideId ? (
        <Link href={memberHref(s.bioguideId)} className="font-medium">
          {name}
        </Link>
      ) : (
        <span>{name}</span>
      )}
      {sponsorTag(s) && <Party party={s.party || sponsorTag(s)}>{sponsorTag(s)}</Party>}
    </span>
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

export const billStage = (b: BillLike) => (b.laws?.length ? 'Law' : stageFromLatest(b.latestAction));

// A bill in a plain list (member pages).
export function BillRow({ b, supporters, showSupporters = false }: { b: BillLike; supporters?: number | null; showSupporters?: boolean }) {
  const type = lc(b.type);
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
        <BillStage stage={billStage(b)} />
      </div>
    </li>
  );
}
