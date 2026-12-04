'use client';

import { type ReactNode } from 'react';
import { KeyRequired, Panel, PanelHead } from '../../page';

// Charts above a Browse collection's list. Their data (and VizProps) is
// @congress/core/browse/viz; these draw it.

export type { VizProps } from '@congress/core/browse/viz';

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
