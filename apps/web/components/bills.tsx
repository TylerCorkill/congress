'use client';

import Link from 'next/link';
import { Party, Pill, type PillTone } from '@congress/ui';
import { fmtDate, label, lc } from '@congress/core/format';
import { billHref, memberHref } from '@congress/core/routes';
import { stageClass } from '@congress/core/status';
import { sponsorName, sponsorTag, stageText, supportersText, type BillLike, type SponsorLike, type WithStatus } from '@congress/core/bills';

// Bill pieces shared by the Bills list, the bill page, search and member pages.

export { sponsorName, sponsorTag, stageText, type BillLike, type SponsorLike } from '@congress/core/bills';

export const BillStage = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stageText(stage)}</Pill>;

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
  const text = supportersText(n);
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

// A bill in a plain list (member pages): what happened in words, after the date. Official
// wording (a text we can't put in words) stops at three lines; a sentence is never cut.
export function BillRow({ b, supporters, showSupporters = false }: { b: WithStatus<BillLike>; supporters?: number | null; showSupporters?: boolean }) {
  const type = lc(b.type);
  const href = billHref(b.congress, type, b.number);
  return (
    <li className="bill-item">
      <Link className="bill-num" href={href}>
        {label(type, b.number)}
      </Link>
      <div className="min-w-0 wrap-anywhere">
        <Link className="bill-title" href={href}>
          {b.title}
        </Link>
        {b.status && (
          <div className={`mt-[3px] text-small text-muted${b.status.plain ? '' : ' line-clamp-3'}`}>
            {b.latestAction && (
              <>
                <b>{fmtDate(b.latestAction.actionDate)}</b> ·{' '}
              </>
            )}
            {b.status.text}
          </div>
        )}
      </div>
      {showSupporters && (
        <div className="flex items-center gap-1.5">
          <SupportersChip n={supporters} />
        </div>
      )}
    </li>
  );
}
