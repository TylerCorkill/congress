'use client';

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

// One floating tooltip for every chart. Charts call showTip(content, event) on
// pointer move and hideTip() on leave; <TooltipLayer/> (in the root layout) draws it.

type Tip = { content: ReactNode; x: number; y: number } | null;
let tip: Tip = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showTip(content: ReactNode, e: { clientX: number; clientY: number }) {
  tip = { content, x: e.clientX, y: e.clientY };
  emit();
}
export function hideTip() {
  if (!tip) return;
  tip = null;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function TooltipLayer() {
  const current = useSyncExternalStore(subscribe, () => tip, () => null);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(hideTip, [pathname]);
  useEffect(() => {
    addEventListener('scroll', hideTip, { passive: true });
    return () => removeEventListener('scroll', hideTip);
  }, []);

  // Keep the tip on screen: flip left/up when it would overflow.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !current) return;
    const r = el.getBoundingClientRect();
    let x = current.x + 14;
    let y = current.y + 14;
    if (x + r.width > innerWidth - 8) x = current.x - 14 - r.width;
    if (y + r.height > innerHeight - 8) y = current.y - 14 - r.height;
    el.style.left = `${Math.max(8, x)}px`;
    el.style.top = `${Math.max(8, y)}px`;
  }, [current]);

  if (!current) return null;
  return (
    <div ref={ref} className="chart-tip" role="tooltip" style={{ left: current.x + 14, top: current.y + 14 }}>
      {current.content}
    </div>
  );
}
