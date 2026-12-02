import type { ReactNode } from 'react';
import { cx } from './cx';

// Presentational tags. Colors follow the design system's rules: stage tones only mark a
// bill's stage, party colors only mark party, vote colors only mark votes.

// A bill's stage, or any short status.
//   neutral: Introduced, In committee · passed: Passed House/Senate · president: To President
//   law: Became law · bad: Vetoed, Failed
export type PillTone = 'neutral' | 'passed' | 'president' | 'law' | 'bad';
const pillTones: Record<PillTone, string> = {
  neutral: 'bg-surface-2 text-muted',
  passed: 'bg-accent-soft text-accent',
  president: 'bg-ind-soft text-ind',
  law: 'bg-success-soft text-success',
  bad: 'bg-danger-soft text-danger',
};
export function Pill({ tone = 'neutral', children, className }: { tone?: PillTone; children?: ReactNode; className?: string }) {
  if (!children) return null;
  return <span className={cx('inline-block rounded-full px-pill-x py-pill-y text-small font-semibold whitespace-nowrap', pillTones[tone], className)}>{children}</span>;
}

// Party tag: D-OR, R, I.
export type PartyKey = 'D' | 'R' | 'I';
const partyTones: Record<PartyKey, string> = {
  D: 'bg-dem-soft text-dem',
  R: 'bg-rep-soft text-rep',
  I: 'bg-ind-soft text-ind',
};
export const partyOf = (p: unknown): PartyKey => {
  const s = String(p || '').charAt(0).toUpperCase();
  return s === 'D' || s === 'R' ? s : 'I';
};
export function Party({ party, children, className }: { party?: string | null; children?: ReactNode; className?: string }) {
  return <span className={cx('inline-block rounded-tag px-tag-x py-tag-y text-caption font-bold', partyTones[partyOf(party)], className)}>{children ?? party}</span>;
}

// How a member voted.
export type VotePosition = 'Yes' | 'No' | 'Present' | 'Not Voting';
const voteTones: Record<VotePosition, string> = {
  Yes: 'bg-yes-soft text-yes',
  No: 'bg-no-soft text-no',
  Present: 'bg-surface-2 text-muted',
  'Not Voting': 'bg-surface-2 text-muted',
};
export function VoteTag({ vote, children, className }: { vote: VotePosition; children?: ReactNode; className?: string }) {
  return <span className={cx('inline-block rounded-tag px-tag-x py-tag-y text-caption font-bold', voteTones[vote], className)}>{children ?? vote}</span>;
}

// Unread count / "updated" marker (nav, watchlist).
export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('inline-block min-w-4.5 rounded-full bg-danger px-1.5 text-center text-caption font-bold text-on-accent', className)}>{children}</span>;
}
