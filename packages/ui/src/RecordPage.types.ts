import { Children, type ReactNode } from 'react';

// The pieces of a record page below its band: RecordSection, Frame, FactList and
// DetailLayout, on every platform (RecordPage.tsx / RecordPage.native.tsx).

export type RecordSectionProps = { title: string; note?: string; children?: ReactNode };

export type FrameProps = { title: string; children?: ReactNode };

export type Fact = { label: string; value: ReactNode };
export type FactListProps = { facts: Fact[] };

export type DetailLayoutProps = {
  children: ReactNode;
  /** One or two frames beside the sections (under them below 1100px); none: full width. */
  aside?: ReactNode;
};

/** Whether there is anything to draw: null, booleans, '' and lists of them are nothing. */
export const hasContent = (children: ReactNode) => Children.toArray(children).some((c) => c !== '');

/** The facts that have a value (0 counts). A FactList with none of them draws nothing. */
export const shownFacts = (facts: Fact[]) => facts.filter(({ value }) => value !== undefined && value !== null && value !== false && value !== '');
