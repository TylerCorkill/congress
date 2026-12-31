'use client';

import { memo } from 'react';
import { Link } from 'react-aria-components';
import { rowBox, titleLink, voteColumns } from './RecordList.types';
import { hasTotals, LOADING_VOTE, NO_TOTALS, TOTALS_LOADING, type ListVote, type VoteListProps, type VoteListRowProps } from './VoteList.types';
import { VoteTotals } from './VoteTotals';
import { cx, focusRing } from './styles';

export type { ListVote, VoteListProps, VoteListRowProps };

const measureLink = `cursor-pointer text-accent underline underline-offset-4 data-hovered:decoration-2 data-pressed:decoration-2 ${focusRing}`;
// A still bar in place of something not here yet.
const bar = (className: string) => <span aria-hidden="true" className={cx('block bg-line', className)} />;

/** One vote as a list item (it goes in a ul). The title and the measure are its links. */
export const VoteListRow = memo(function VoteListRow(props: VoteListRowProps) {
  const { number, date, title, href, question, measure, measureHref, yes, no, totalsPending, noTotalsReason, result, loading, testID, stacked, className } = props;
  const wide = !stacked;
  const block = wide && 'tablet:block';
  return (
    <li data-testid={testID} aria-busy={loading || undefined} className={cx(rowBox, wide && voteColumns, className)}>
      <div className="min-w-0 wrap-anywhere text-muted">
        <span className={cx(block)}>{number}</span>
        {date && (
          <>
            <span className={cx(wide && 'tablet:hidden')}>, </span>
            <span className={cx(block)}>{date}</span>
          </>
        )}
      </div>
      <div className="min-w-0 wrap-anywhere">
        {loading ? (
          <div className="flex flex-col gap-3">
            {bar('h-4 w-3/4')}
            {bar('h-3 w-2/5')}
            <span className="text-muted">{LOADING_VOTE}</span>
          </div>
        ) : (
          <>
            <div className="font-serif text-item">
              {href ? (
                <Link href={href} className={cx(titleLink, focusRing)}>
                  {title}
                </Link>
              ) : (
                title
              )}
            </div>
            {(question || measure) && (
              <div className="mt-0.75 text-muted">
                {question}
                {question && measure && ', '}
                {measure &&
                  (measureHref ? (
                    <Link href={measureHref} className={measureLink}>
                      {measure}
                    </Link>
                  ) : (
                    measure
                  ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className={cx('mt-1 flex min-w-0 flex-col gap-1.5', wide && 'tablet:mt-0')}>
        {loading ? (
          bar('h-2.5 w-full')
        ) : (
          <>
            {hasTotals(yes, no) ? (
              <VoteTotals yes={yes!} no={no!} compact />
            ) : totalsPending ? (
              // as tall as the counts and bar that will take its place
              <div>
                {bar('mt-7.5 h-2.5')}
                <span className="sr-only">{TOTALS_LOADING}</span>
              </div>
            ) : (
              <div className="text-muted">
                <span className="block">{NO_TOTALS}</span>
                {noTotalsReason && <span className="block text-small">{noTotalsReason}</span>}
              </div>
            )}
            {result && <span className="wrap-anywhere">{result}</span>}
          </>
        )}
      </div>
    </li>
  );
});

/** Votes as a plain list with a line between them. Nothing without votes. */
export function VoteList({ votes, stacked, className }: VoteListProps) {
  if (!votes.length) return null;
  return (
    <ul className={cx('m-0 min-w-0 list-none border-b border-line p-0', className)}>
      {votes.map(({ key, ...vote }) => (
        <VoteListRow key={key} {...vote} stacked={stacked} />
      ))}
    </ul>
  );
}
