import type { ReactNode } from 'react';

// Card, Section, Facts, Notice and ErrorBox props on every platform (Card.tsx /
// Card.native.tsx).

export type CardProps = {
  /** The web element (div, section, ...); native draws a View either way. */
  as?: 'div' | 'section' | 'article' | 'form';
  /** The standard inset; leave it off for cards that hold full-bleed rows or tabs. */
  padded?: boolean;
  /** Web only (Tailwind classes). */
  className?: string;
  children?: ReactNode;
  id?: string;
};

export type SectionProps = { title: ReactNode; aside?: ReactNode; children?: ReactNode; id?: string };

export type FactProps = { name: string; children?: ReactNode };
export type FactsProps = { children: ReactNode; className?: string };

/** warning: demo key, partial data · danger: failed actions · info: tips · success. */
export type NoticeTone = 'info' | 'warning' | 'danger' | 'success';
export type NoticeProps = { tone?: NoticeTone; children: ReactNode; className?: string };

export type ErrorBoxProps = { children: ReactNode };

/** Whether a Section has a body to show (it renders nothing otherwise). */
export const hasBody = (children: ReactNode) => !(children == null || children === false || children === '');

/** Whether a Fact has a value to show (0 counts). */
export const hasValue = (children: ReactNode) => !!children || children === 0;
