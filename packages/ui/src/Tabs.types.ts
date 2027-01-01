import type { ReactNode } from 'react';

// Props every platform's Tabs take (Tabs.tsx: React Aria, Tabs.native.tsx). The web adds
// React Aria's; types.check.ts proves the web props accept these.

export type TabKey = string | number;

export type TabsCommonProps = {
  /** The selected tab's id (controlled, from state or the URL). */
  selectedKey?: TabKey;
  defaultSelectedKey?: TabKey;
  onSelectionChange?: (key: TabKey) => void;
  /** Tabs that can't be selected. */
  disabledKeys?: Iterable<TabKey>;
  children?: ReactNode;
  /** Web only (Tailwind classes). */
  className?: string;
};

export type TabListCommonProps = {
  /** Names the tab strip ("Bill"). */
  'aria-label'?: string;
  children?: ReactNode;
  className?: string;
};

export type TabCommonProps = {
  id: TabKey;
  /** A count, after the label and a comma: "Cosponsors, 57". 0 shows ", 0". */
  count?: number | string;
  children: ReactNode;
  className?: string;
};

export type TabPanelCommonProps = {
  /** The Tab id it belongs to; only the selected one renders. */
  id: TabKey;
  children?: ReactNode;
  className?: string;
};

/** A tab's count as shown: a number gets thousands separators, a string stays as it is. */
export const countOf = (count: number | string): string => (typeof count === 'number' ? count.toLocaleString('en-US') : count);
