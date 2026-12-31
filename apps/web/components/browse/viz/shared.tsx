'use client';

import { useState, type ReactNode } from 'react';
import { Button, RecordSection } from '@congress/ui';
import { ShownTables } from '../../charts/core';
import { KeyRequired, Panel, PanelHead } from '../../page';

// Charts above a Browse collection's list. Their data (and VizProps) is
// @congress/core/browse/viz; these draw it.

export type { VizProps } from '@congress/core/browse/viz';

// A collection chart on the page background: h2 and note, then one row with the status text
// and "Hide chart", then the chart, whose "Show data table" button always shows.
export function ChartSection({ title, blurb, status, hideable = false, children }: { title: string; blurb: string; status?: ReactNode; hideable?: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <RecordSection title={title} note={blurb}>
      {(status || hideable) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {!hidden && status && <span className="num text-small text-muted">{status}</span>}
          {/* pulled left by its padding and border, so its words start where the heading does */}
          {hideable && (
            <Button variant="quiet" className="-ml-2.25" aria-expanded={!hidden} onPress={() => setHidden((h) => !h)}>
              {hidden ? 'Show chart' : 'Hide chart'}
            </Button>
          )}
        </div>
      )}
      {!hidden && (
        <ShownTables value>
          <div className="on-page flex min-w-0 flex-col gap-3.5">{children}</div>
        </ShownTables>
      )}
    </RecordSection>
  );
}

// The card of the House roll call map, which nothing reaches (it goes with the old look).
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
