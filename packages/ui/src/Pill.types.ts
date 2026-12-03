import type { ReactNode } from 'react';

// Pill, Party, VoteTag and Badge props on every platform (Pill.tsx / Pill.native.tsx).
// Colours follow the design system's rules: stage tones only mark a bill's stage, party
// colours only mark party, vote colours only mark votes.

/**
 * A bill's stage, or any short status. neutral: Introduced, In committee · passed: Passed
 * House/Senate · president: To President · law: Became law · bad: Vetoed, Failed.
 */
export type PillTone = 'neutral' | 'passed' | 'president' | 'law' | 'bad';
export type PillProps = { tone?: PillTone; children?: ReactNode; className?: string };

export type PartyKey = 'D' | 'R' | 'I';
export const partyOf = (p: unknown): PartyKey => {
  const s = String(p || '').charAt(0).toUpperCase();
  return s === 'D' || s === 'R' ? s : 'I';
};
export type PartyProps = { party?: string | null; children?: ReactNode; className?: string };

export type VotePosition = 'Yes' | 'No' | 'Present' | 'Not Voting';
export type VoteTagProps = { vote: VotePosition; children?: ReactNode; className?: string };

export type BadgeProps = { children: ReactNode; className?: string };
