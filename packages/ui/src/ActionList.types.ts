import type { ReactNode } from 'react';

// ActionList props on every platform (ActionList.tsx / ActionList.native.tsx).

export type ListAction = {
  /** Already formatted ("Dec 11, 2026"). */
  date: string;
  /** What happened, in a sentence; may hold links. */
  text: ReactNode;
  /** The official wording, which may hold links; left out when it says the same. */
  official?: ReactNode;
  chamber?: string;
  /** Extras under the sentence, such as committee links. */
  meta?: ReactNode;
};

export type ActionListProps = {
  /** Newest first. */
  actions: ListAction[];
  /** Web only (Tailwind classes). */
  className?: string;
};

// A row's columns: stacked under 700px, the date beside the sentence from there; narrower
// beside the frames of a DetailLayout. The widths are the record list's first column.
export const actionColumns =
  'tablet:grid-cols-[128px_minmax(0,1fr)] desktop:grid-cols-[150px_minmax(0,1fr)] desktop:in-data-beside:grid-cols-[130px_minmax(0,1fr)]';
