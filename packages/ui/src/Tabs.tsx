'use client';

import type { ReactNode } from 'react';
import {
  Tab as RACTab,
  TabList as RACTabList,
  TabPanel as RACTabPanel,
  Tabs as RACTabs,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
} from 'react-aria-components';
import { focusRing, withBase } from './styles';

// Tabs on React Aria: Tab focuses the selected tab, the arrow keys move between tabs
// and select them, Home/End jump to the ends. Control them with selectedKey and
// onSelectionChange (from state or the URL); only the selected TabPanel is rendered.
//
//   <Tabs selectedKey={tab} onSelectionChange={setTab}>
//     <TabList aria-label="Bill"><Tab id="actions" count={82}>Actions</Tab>…</TabList>
//     <TabPanel id="actions">…</TabPanel>
//   </Tabs>

export function Tabs({ className, ...props }: TabsProps) {
  return <RACTabs {...props} className={withBase(className, 'flex flex-col')} />;
}

// The strip's bottom line is an inset shadow, not a border: the background layer paints
// under the tabs, so the selected tab's underline covers it without -mb-px. Pulling the
// tabs past the box with -mb-px overflowed it vertically, and overflow-x-auto makes
// overflow-y auto too, so the strip got its own vertical scrollbar (#18).
export function TabList<T extends object>({ className, ...props }: TabListProps<T>) {
  return <RACTabList {...props} className={withBase(className, 'flex gap-0.5 overflow-x-auto px-2 shadow-[inset_0_-1px_0_var(--border)]')} />;
}

export function Tab({ className, count, children, ...props }: Omit<TabProps, 'children'> & { count?: ReactNode; children: ReactNode }) {
  return (
    <RACTab
      {...props}
      className={withBase(
        className,
        `flex cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-3.5 py-3 text-control whitespace-nowrap text-muted no-underline data-hovered:text-ink data-hovered:no-underline data-selected:border-accent data-selected:font-semibold data-selected:text-ink ${focusRing} data-focus-visible:-outline-offset-2`,
      )}
    >
      {children}
      {count != null && <span className="num rounded-full bg-surface-2 px-2 text-small font-normal text-muted">{count}</span>}
    </RACTab>
  );
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <RACTabPanel {...props} className={withBase(className, `${focusRing} data-focus-visible:-outline-offset-2`)} />;
}
