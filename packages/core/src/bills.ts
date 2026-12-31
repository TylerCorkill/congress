import { currentCongress } from './format';
import { rowStatus, type BillStatus } from './sentences';
import { stageFromLatest } from './status';

// Bill helpers shared by the Bills list, the bill page, search and member pages.

// Stage names as the #4 designs show them.
const STAGE_TEXT: Record<string, string> = { Committee: 'In committee', Law: 'Became law' };
export const stageText = (stage: string) => STAGE_TEXT[stage] ?? stage;

// A sponsor as the API gives it: fullName "Rep. DeFazio, Peter A. [D-OR-4]".
export type SponsorLike = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; party?: string; state?: string; district?: number | string | null };
export const sponsorName = (s: SponsorLike) => (s.fullName ? s.fullName.replace(/\s*\[.*\]$/, '') : [s.firstName, s.lastName].filter(Boolean).join(' '));
// "D-OR-4", "R-TX", or what the bracket in fullName says.
export function sponsorTag(s: SponsorLike): string {
  if (s.party && s.state) return [s.party, s.state, s.district || null].filter(Boolean).join('-');
  return s.fullName?.match(/\[(.*)\]$/)?.[1] ?? s.party ?? '';
}

// Supporters = sponsor + active cosponsors, as a sentence (undefined while counting is not handled here).
export const supportersText = (n: number | null) =>
  n == null ? 'Supporter count unavailable' : `${n} supporter${n === 1 ? '' : 's'}: sponsor + ${Math.max(0, n - 1)} cosponsor${n === 2 ? '' : 's'}`;

export type BillLike = {
  congress?: number;
  type?: string;
  number?: string;
  title?: string;
  latestAction?: { actionDate?: string; text?: string };
  laws?: unknown[];
  introducedDate?: string;
};

export type WithStatus<B> = B & { status: BillStatus | null };

/** A list row's bill with its status sentence, from what the row already has: no requests. */
export const withStatus = <B extends BillLike>(b: B): WithStatus<B> => ({
  ...b,
  status: rowStatus(
    { type: String(b.type ?? ''), congress: Number(b.congress), currentCongress: currentCongress(), laws: b.laws, introducedDate: b.introducedDate },
    b.latestAction,
  ),
});

export const billStage = (b: BillLike) => (b.laws?.length ? 'Law' : stageFromLatest(b.latestAction, String(b.type ?? '')));
