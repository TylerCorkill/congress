import { cx } from './cx';
import { partyOf, type BadgeProps, type PartyKey, type PartyProps, type PillProps, type PillTone, type VotePosition, type VoteTagProps } from './Pill.types';

// Presentational tags. Colors follow the design system's rules: stage tones only mark a
// bill's stage, party colors only mark party, vote colors only mark votes. Props:
// Pill.types.ts; native: Pill.native.tsx.
export { partyOf };
export type { BadgeProps, PartyKey, PartyProps, PillProps, PillTone, VotePosition, VoteTagProps };

// A bill's stage, or any short status.
//   neutral: Introduced, In committee · passed: Passed House/Senate · president: To President
//   law: Became law · bad: Vetoed, Failed
const pillTones: Record<PillTone, string> = {
  neutral: 'bg-surface-2 text-muted',
  passed: 'bg-accent-soft text-accent',
  president: 'bg-ind-soft text-ind',
  law: 'bg-success-soft text-success',
  bad: 'bg-danger-soft text-danger',
};
export function Pill({ tone = 'neutral', children, className }: PillProps) {
  if (!children) return null;
  return <span className={cx('inline-block rounded-full px-pill-x py-pill-y text-small font-semibold whitespace-nowrap', pillTones[tone], className)}>{children}</span>;
}

// Party tag: D-OR, R, I.
const partyTones: Record<PartyKey, string> = {
  D: 'bg-dem-soft text-dem',
  R: 'bg-rep-soft text-rep',
  I: 'bg-ind-soft text-ind',
};
export function Party({ party, children, className }: PartyProps) {
  return <span className={cx('inline-block rounded-tag px-tag-x py-tag-y text-caption font-bold', partyTones[partyOf(party)], className)}>{children ?? party}</span>;
}

// How a member voted.
const voteTones: Record<VotePosition, string> = {
  Yes: 'bg-yes-soft text-yes',
  No: 'bg-no-soft text-no',
  Present: 'bg-surface-2 text-muted',
  'Not Voting': 'bg-surface-2 text-muted',
};
export function VoteTag({ vote, children, className }: VoteTagProps) {
  return <span className={cx('inline-block rounded-tag px-tag-x py-tag-y text-caption font-bold', voteTones[vote], className)}>{children ?? vote}</span>;
}

// Small count marker (e.g. a number of new items).
export function Badge({ children, className }: BadgeProps) {
  return <span className={cx('inline-block min-w-4.5 rounded-full bg-danger px-1.5 text-center text-caption font-bold text-on-accent', className)}>{children}</span>;
}
