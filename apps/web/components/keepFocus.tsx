'use client';

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { cx } from '@congress/ui';

// A control that takes itself away (a pager under a list that reloads, "Try again", "Clear the
// filter") would drop the keyboard's focus on <body>. One way to keep it, for every page.

/** Wraps a control's action so focus moves to something that stays, before the control goes. */
export type Keep = (act: () => void) => () => void;

/** The ring for what focus is sent to that isn't a control. */
export const keptRing = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

/** `keep` for a link that goes once followed (a filter's chip). One opened in a new tab stays. */
export const keepOnClick = (keep?: Keep, act: () => void = () => {}) =>
  keep &&
  ((e: MouseEvent) => {
    if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) keep(act)();
  });

/**
 * `ref` goes on an element that stays (with `tabIndex={-1}`): `keep(act)` focuses it and then
 * acts. A change of `moved` (a new page of a list) also focuses it, if the control went with
 * the old content.
 */
export function useKeptFocus<T extends HTMLElement>(moved?: unknown) {
  const ref = useRef<T>(null);
  const last = useRef(moved);
  useEffect(() => {
    if (last.current === moved) return;
    last.current = moved;
    if (document.activeElement === document.body) ref.current!.focus({ preventScroll: true });
  }, [moved]);
  const keep: Keep = (act) => () => {
    ref.current!.focus({ preventScroll: true });
    act();
  };
  return { ref, keep };
}

/** A part of a page whose content replaces the control that asked for it: focus stays on the part. */
export function Held({ moved, id, className, children }: { moved?: unknown; id?: string; className?: string; children: (keep: Keep) => ReactNode }) {
  const { ref, keep } = useKeptFocus<HTMLDivElement>(moved);
  return (
    // empty, it takes no room between its neighbours and can still hold focus
    <div ref={ref} id={id} tabIndex={-1} className={cx('flex min-w-0 flex-col empty:sr-only', keptRing, className)}>
      {children(keep)}
    </div>
  );
}

/**
 * For a page that is replaced whole, where nothing stays to hold focus. `keep(act)` remembers
 * that it was asked for; once `busy` is over, a lost focus lands on the new error, else on the
 * page's title.
 */
export function useLandFocus(busy: boolean): Keep {
  const asked = useRef(false);
  useEffect(() => {
    if (!asked.current || busy) return;
    asked.current = false;
    if (document.activeElement !== document.body) return;
    const to = document.querySelector<HTMLElement>('main [role="alert"]') ?? document.querySelector<HTMLElement>('main h1');
    if (!to) return;
    to.tabIndex = -1;
    to.focus({ preventScroll: true });
  });
  return (act) => () => {
    asked.current = true;
    act();
  };
}
