import type { ReactNode } from 'react';

// Notice and ErrorBox props on every platform (Notice.tsx / Notice.native.tsx).

/** What a notice is about. None changes its colour; `danger` makes it urgent. */
export type NoticeTone = 'info' | 'warning' | 'danger' | 'success';
export type NoticeProps = {
  tone?: NoticeTone;
  /** A bold line over the text. */
  title?: string;
  /** Announced to screen readers at once (an alert); defaults to `tone === 'danger'`. */
  urgent?: boolean;
  /** A button or link under the text. */
  action?: ReactNode;
  children?: ReactNode;
  /** Web only (Tailwind classes). */
  className?: string;
};

export type ErrorBoxProps = { children: ReactNode; title?: string; action?: ReactNode };

/** Whether there is a body to show (0 counts). */
export const hasBody = (children: ReactNode) => !(children == null || children === false || children === '');
