import { PARTY_NAME, type PartyKey } from '@congress/core/format';
import { cx } from './cx';
import { partySplit, type PartySplitProps } from './PartySplit.types';

// A thin bar split by party with the counts below it, largest first. It has no frame or
// heading: the page puts it in a Frame. The names say what the colors do, so the bar is
// hidden from screen readers.
export type { PartySplitProps };

const BAR: Record<PartyKey, string> = { D: 'bg-dem', R: 'bg-rep', I: 'bg-ind' };
const NAME: Record<PartyKey, string> = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };

export function PartySplit({ counts, className }: PartySplitProps) {
  const { bar, rows } = partySplit(counts);
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div aria-hidden="true" className="flex h-5 gap-[3px] forced-color-adjust-none">
        {bar.length ? (
          bar.map((p) => <span key={p.party} className={cx('min-w-0.5', BAR[p.party])} style={{ flex: `${p.count} 1 0%` }} />)
        ) : (
          <span className="flex-1 bg-line" />
        )}
      </div>
      {rows.length > 0 && (
        <ul className="m-0 list-none p-0">
          {rows.map((p) => (
            <li key={p.party} className="flex items-baseline justify-between gap-3 border-t border-line py-3">
              <b className={cx('text-small font-bold', NAME[p.party])}>{PARTY_NAME[p.party]}</b>{' '}
              <span className="num font-serif text-figure-sm">{p.count.toLocaleString('en-US')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
