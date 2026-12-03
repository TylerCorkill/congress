'use client';

import { type ReactNode } from 'react';
import type { AppDispatch } from '@congress/core/store';
import { KeyRequired, Panel, PanelHead } from '../../page';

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

// Older chart card, kept for the charts not yet on ChartCard (components/page.tsx): same
// panel and title row, with a status line on the right.
export function VizCard({ title, blurb, status, actions, children }: { title: string; blurb: string; status?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <Panel className="flex flex-col gap-3.5">
      <PanelHead
        title={title}
        blurb={blurb}
        aside={
          (status || actions) && (
            <>
              {status && <span className="num text-small text-muted">{status}</span>}
              {actions}
            </>
          )
        }
      />
      {children}
    </Panel>
  );
}
export const NeedKey = () => <KeyRequired />;
