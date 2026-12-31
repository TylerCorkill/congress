'use client';

import { Children, useEffect, useRef, type ReactNode } from 'react';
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
import { focusRingInset, withBase } from './styles';
import { countOf, type TabCommonProps } from './Tabs.types';

// Tabs on React Aria: Tab focuses the selected tab, the arrow keys move between tabs
// and select them, Home/End jump to the ends. Control them with selectedKey and
// onSelectionChange (from state or the URL); only the selected TabPanel is rendered. The
// strip scrolls sideways, and brings the selected tab into view without animating.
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
  return (
    <RACTabList
      {...props}
      className={withBase(className, 'flex gap-6 overflow-x-auto px-2 shadow-[inset_0_-1px_0_var(--border-strong)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden')}
    />
  );
}

// Scrolls its strip sideways until the tab it sits in shows. Not scrollIntoView, which
// would scroll the page too. Inside the tab, so it runs once React Aria has drawn it.
function KeepInView({ selected }: { selected: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!selected) return;
    const tab = ref.current!.parentElement!;
    const strip = tab.parentElement!;
    const t = tab.getBoundingClientRect();
    const s = strip.getBoundingClientRect();
    if (t.left < s.left) strip.scrollLeft += t.left - s.left;
    else if (t.right > s.right) strip.scrollLeft += t.right - s.right;
  }, [selected]);
  return <span ref={ref} hidden />;
}

export function Tab({ className, count, children, ...props }: Omit<TabProps, 'children'> & { count?: TabCommonProps['count']; children: ReactNode }) {
  const suffix = count == null ? '' : `, ${countOf(count)}`;
  return (
    <RACTab
      {...props}
      className={withBase(
        className,
        `num flex shrink-0 cursor-pointer items-center py-3 text-body whitespace-nowrap text-ink no-underline underline-offset-4 data-disabled:cursor-default data-disabled:text-muted data-hovered:underline data-selected:font-bold data-selected:no-underline data-selected:shadow-[inset_0_-3px_0_var(--accent)] ${focusRingInset}`,
      )}
    >
      {({ isSelected }) => (
        <>
          <KeepInView selected={isSelected} />
          {/* The hidden bold copy holds the width, so tabs don't move when the selection does. */}
          <span data-label={Children.toArray(children).filter((c) => typeof c !== 'object').join('') + suffix} className="flex flex-col items-center after:invisible after:h-0 after:overflow-hidden after:font-bold after:content-[attr(data-label)]">
            <span>
              {children}
              {suffix}
            </span>
          </span>
        </>
      )}
    </RACTab>
  );
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <RACTabPanel {...props} className={withBase(className, focusRingInset)} />;
}
