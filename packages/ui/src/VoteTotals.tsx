import { cx } from './cx';
import { voteCount, voteShares, type VoteTotalsProps } from './VoteTotals.types';

// The two counts of a roll call over a bar: Yes always on the left, No on the right, each
// with its word. The bar shows only their shares and is hidden from screen readers, which
// read the counts. A side with no votes has no sliver; with none at all it is an empty track.
export { voteShares };
export type { VoteTotalsProps };

export function VoteTotals({ yes, no, compact, className }: VoteTotalsProps) {
  const [y, n] = voteShares(yes, no);
  const side = (count: number, word: string, tone: string) =>
    compact ? (
      <span className={tone}>{`${voteCount(count)} ${word.toLowerCase()}`}</span>
    ) : (
      <span className={tone}>
        <span className="font-serif text-vote-total">{voteCount(count)}</span> <b className="text-item font-bold">{word}</b>
      </span>
    );
  return (
    <div className={className}>
      <div className={cx('num flex items-baseline justify-between gap-4', compact ? 'mb-1 font-bold' : 'mb-3')}>
        {side(yes, 'Yes', 'text-yes')}
        {side(no, 'No', 'text-no')}
      </div>
      <div aria-hidden="true" className={cx('flex gap-0.75 forced-color-adjust-none', compact ? 'h-2.5' : 'h-5')}>
        {y > 0 && <span className="min-w-0.5 basis-0 bg-yes" style={{ flexGrow: y }} />}
        {n > 0 && <span className="min-w-0.5 basis-0 bg-no" style={{ flexGrow: n }} />}
        {y + n === 0 && <span className="flex-1 bg-scale-2" />}
      </div>
    </div>
  );
}
