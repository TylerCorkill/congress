import { voteCount } from './VoteTotals.types';

// VoteList and VoteListRow props on every platform (VoteList.tsx / VoteList.native.tsx).
// Plain values only, so a row redraws only when its own change.

export type ListVote = {
  key: string;
  /** "House vote 355" */
  number: string;
  /** Already formatted ("Dec 11"). */
  date?: string;
  /** What it was about; needed unless the row is loading. */
  title?: string;
  /** The vote's page. */
  href?: string;
  /** "On Passage" */
  question?: string;
  /** The measure voted on ("H.R. 11270"), at the end of the question line. */
  measure?: string;
  measureHref?: string;
  yes?: number;
  no?: number;
  /** The totals are still coming: a still placeholder bar. */
  totalsPending?: boolean;
  /** Why there are no totals, under "No totals". */
  noTotalsReason?: string;
  /** The official result, in words. */
  result?: string;
  /** Nothing but the number is known yet: a still skeleton with "Loading". */
  loading?: boolean;
  /** data-testid on the web's row; on native it sits on the title link. */
  testID?: string;
};

type Layout = {
  /** The phone layout at any width, for a column too narrow for three. */
  stacked?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
};

export type VoteListRowProps = Omit<ListVote, 'key'> & Layout;
export type VoteListProps = Layout & { votes: ListVote[] };

export const LOADING_VOTE = 'Loading';
export const NO_TOTALS = 'No totals';
export const TOTALS_LOADING = 'Totals loading';

/** Whether there are counts to draw: both known, and not 0 to 0. */
export const hasTotals = (yes?: number, no?: number): boolean => yes !== undefined && no !== undefined && yes + no > 0;

/** The row as one sentence, for the native title link's label. */
export function voteSentence({ number, date, title, question, measure, yes, no, totalsPending, noTotalsReason, result }: VoteListRowProps): string {
  const totals = hasTotals(yes, no)
    ? `${voteCount(yes!)} yes, ${voteCount(no!)} no`
    : totalsPending
      ? TOTALS_LOADING
      : [NO_TOTALS, noTotalsReason].filter(Boolean).join('. ');
  return [[number, date].filter(Boolean).join(', '), title, [question, measure].filter(Boolean).join(', '), totals, result]
    .filter(Boolean)
    .map((part) => part!.replace(/\.$/, ''))
    .join('. ');
}
