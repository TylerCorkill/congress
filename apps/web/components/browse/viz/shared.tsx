'use client';

import { type ReactNode } from 'react';
import type { AppDispatch } from '@/store/store';
import { Spacer } from '../../ui';

// Charts above a Browse collection's list. Each gets the rows' detail records the
// list already fetches (`details`), and can swap the list for a subset it loaded
// itself (`showItems`). `clearSignal` changes when the list asks it to unpick.

export type VizProps<T, D> = {
  congress: number;
  sub: string;
  total: number;
  items: T[];
  details: Map<string, D | null>;
  showItems: (subset: T[] | null, note?: string) => void;
  clearSignal: number;
};

export const sub0 = { subscribe: false } as const;
export const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as { unwrap: () => Promise<R> }).unwrap();

export function VizCard({ title, blurb, status, actions, children }: { title: string; blurb: string; status?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card px-[18px] py-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-sans text-heading">{title}</h2>
        <Spacer />
        <span className="text-small text-muted">{status}</span>
        {actions}
      </div>
      <p className="mt-1 mb-2.5 text-small text-muted">{blurb}</p>
      {children}
    </section>
  );
}
export const NeedKey = () => <div className="px-4 py-10 text-center text-small text-muted">This chart needs its own API key (the shared DEMO_KEY can’t afford the requests).</div>;
