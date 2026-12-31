'use client';

import { useEffect, useRef, type MouseEvent } from 'react';
import type { BillTab } from '@congress/core/views/bill';

/**
 * Open one of the tabs further down the page from a link: choose it, then scroll to it and
 * focus it once it is the selected one. A modified or middle click is left to the browser.
 */
export function useOpenTab(tab: BillTab, setTab: (t: BillTab) => void) {
  const wanted = useRef<BillTab>(undefined);
  const focusTab = () => {
    wanted.current = undefined;
    const el = document.querySelector<HTMLElement>('#bill-tabs [role="tab"][aria-selected="true"]')!;
    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (wanted.current === tab) focusTab();
  }, [tab]);
  return (e: MouseEvent, t: BillTab) => {
    // a new tab or window of the address, as any link does
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    if (t === tab) return focusTab();
    wanted.current = t;
    setTab(t);
  };
}
