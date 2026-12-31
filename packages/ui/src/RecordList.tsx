'use client';

import { Link } from 'react-aria-components';
import { LOADING_DETAILS, rowBox, rowColumns, titleLink, type ListRecord, type RecordListProps, type RecordRowProps, type StatusLayout } from './RecordList.types';
import { hasContent } from './RecordPage.types';
import { cx, focusRing } from './styles';

export type { ListRecord, RecordListProps, RecordRowProps, StatusLayout };

// Links a caller puts in meta or status are told apart by more than colour.
const words = 'mt-0.75 [&_a]:underline [&_a]:underline-offset-4';

/** One record as a list item (it goes in a ul). Only the title is a link. */
export function RecordRow({ number, title, href, meta, status, date, testID, loading, statusLayout = 'phrase', stacked, className }: RecordRowProps) {
  const sentence = statusLayout === 'sentence';
  const wide = !stacked;
  const hasStatus = hasContent(status);
  // The third column: the date, and for a phrase the status before it.
  const phrase = !sentence && hasStatus;
  return (
    <li data-testid={testID} className={cx(rowBox, wide && rowColumns, className)}>
      <span className="min-w-0 wrap-anywhere text-muted">{number}</span>
      <div className="min-w-0 wrap-anywhere">
        <div className="font-serif text-item">
          {href ? (
            // the title is what gets pressed: at least 44px tall on a phone, on one line too, moving nothing
            <Link href={href} className={cx(titleLink, focusRing, '-my-2.5 inline-block py-2.5')}>
              {title}
            </Link>
          ) : (
            title
          )}
        </div>
        {loading ? <div className="mt-0.75 text-muted">{LOADING_DETAILS}</div> : hasContent(meta) && <div className={cx(words, 'text-muted')}>{meta}</div>}
        {sentence && hasStatus && <div className={words}>{status}</div>}
      </div>
      {(phrase || date) && (
        <div
          className={cx(
            'min-w-0 wrap-anywhere',
            wide && !sentence && 'tablet:flex tablet:flex-col desktop:grid desktop:grid-cols-[170px_100px] desktop:items-start desktop:gap-x-5 desktop:in-data-beside:flex',
          )}
        >
          {phrase && <span className="min-w-0 [&_a]:underline [&_a]:underline-offset-4">{status}</span>}
          {phrase && date && <span className={cx(wide && 'tablet:hidden')}>, </span>}
          {date && (
            <span
              className={cx(
                sentence ? 'block text-muted' : wide && 'tablet:text-muted',
                wide && sentence && 'tablet:text-right',
                wide && !sentence && 'desktop:col-start-2 desktop:text-right desktop:in-data-beside:text-left',
              )}
            >
              {date}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

/** Records as a plain list with a line between them. Nothing without records. */
export function RecordList({ records, statusLayout, stacked, className }: RecordListProps) {
  if (!records.length) return null;
  return (
    <ul className={cx('m-0 min-w-0 list-none border-b border-line p-0', className)}>
      {records.map(({ key, ...record }) => (
        <RecordRow key={key} {...record} statusLayout={statusLayout} stacked={stacked} />
      ))}
    </ul>
  );
}
