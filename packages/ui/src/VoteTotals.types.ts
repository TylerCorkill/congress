// VoteTotals props and math on every platform (VoteTotals.tsx / VoteTotals.native.tsx).
export type VoteTotalsProps = {
  yes: number;
  no: number;
  /** The one-line form for list rows: "376 yes" and "43 no" over a thinner bar. */
  compact?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
};

/** A count as text, grouped: 1,204. */
export const voteCount = (n: number) => n.toLocaleString('en-US');

/** Yes's and No's shares of the bar (0 to 1), of yes and no votes only; both 0 with none cast. */
export function voteShares(yes: number, no: number): [yes: number, no: number] {
  const cast = yes + no;
  return cast ? [yes / cast, no / cast] : [0, 0];
}
