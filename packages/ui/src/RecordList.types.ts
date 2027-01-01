import type { ReactNode } from 'react';

// RecordList and RecordRow props on every platform (RecordList.tsx / RecordList.native.tsx),
// and the columns they share with LoadingRows.

export type ListRecord = {
  key: string;
  /** The citation, already formatted ("H.R. 11270"). */
  number: string;
  title: string;
  /** Where the title goes; without it the title is plain text. */
  href?: string;
  /** Who or where, under the title; may hold links. */
  meta?: ReactNode;
  /** Where the record stands, in words; may hold links. */
  status?: ReactNode;
  /** Already formatted ("Dec 11"). */
  date?: string;
  /** data-testid on the web's row; on native it sits on the title link. */
  testID?: string;
  /** The details are still coming: "Loading details" takes the meta line. */
  loading?: boolean;
};

/**
 * `phrase`: a short status in its own column. `sentence`: the status is a line of its own
 * under the meta line, wrapping freely (official text can stand in for it).
 */
export type StatusLayout = 'phrase' | 'sentence';

type Layout = {
  /** "phrase" by default. */
  statusLayout?: StatusLayout;
  /** The phone layout at any width, for a column too narrow for three. */
  stacked?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
};

export type RecordRowProps = Omit<ListRecord, 'key'> & Layout;
export type RecordListProps = Layout & { records: ListRecord[] };

export const LOADING_DETAILS = 'Loading details';

// One row: stacked under 700px; number, text and a third column from 700px, wider from
// 1100px. Beside the frames of a DetailLayout (data-beside) that column is narrow again.
export const rowBox = 'grid grid-cols-1 gap-x-5 gap-y-1 border-t border-line py-4';
export const rowColumns =
  'tablet:grid-cols-[128px_minmax(0,1fr)_130px] desktop:grid-cols-[150px_minmax(0,1fr)_330px] desktop:in-data-beside:grid-cols-[130px_minmax(0,1fr)_150px]';

/** The same outer columns for native, in points: [number, third], with `gap` between columns. */
export const COLUMNS = { tablet: [128, 130], desktop: [150, 330], beside: [130, 150], gap: 20 } as const;

// VoteList's: the same, but a wider third column from 700px, which holds the counts and bar.
export const voteColumns =
  'tablet:grid-cols-[128px_minmax(0,1fr)_220px] desktop:grid-cols-[150px_minmax(0,1fr)_290px] desktop:in-data-beside:grid-cols-[130px_minmax(0,1fr)_150px]';
export const VOTE_COLUMNS = { ...COLUMNS, tablet: [128, 220], desktop: [150, 290] } as const;

/** A title link on the web, here and in VoteList (the focus ring is added by the caller). */
export const titleLink = 'cursor-pointer text-ink no-underline underline-offset-4 data-hovered:underline data-pressed:underline';

/** The status and date columns the third one splits into for a phrase on a desktop. */
export const PHRASE_COLUMNS = [190, 120] as const;
