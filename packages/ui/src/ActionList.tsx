import type { ActionListProps, ListAction } from './ActionList.types';
import { actionColumns } from './ActionList.types';
import { hasContent } from './RecordPage.types';
import { rowBox } from './RecordList.types';
import { cx } from './cx';

export type { ActionListProps, ListAction };

/** A dated list of what happened, as an ordered list. Presentational: no React Aria, no hooks. */
export function ActionList({ actions, className }: ActionListProps) {
  if (!actions.length) return null;
  return (
    <ol className={cx('m-0 min-w-0 list-none p-0', className)}>
      {actions.map(({ date, text, official, chamber, meta }, i) => (
        <li key={i} className={cx(rowBox, actionColumns)}>
          <span className="min-w-0 wrap-anywhere text-muted">{date}</span>
          <div className="min-w-0 wrap-anywhere [&_a]:underline [&_a]:underline-offset-4">
            <div className="font-serif text-reading">{text}</div>
            {official ? <div className="mt-1 text-small text-muted">{official}</div> : null}
            {(chamber || hasContent(meta)) && (
              <div className="mt-1 text-small text-muted">
                {chamber}
                {chamber && hasContent(meta) && ', '}
                {meta}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
