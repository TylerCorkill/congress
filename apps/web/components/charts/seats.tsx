'use client';

import { useMemo } from 'react';
import { hasYesOrNo, seatLegend, seatScene, seatTable } from '@congress/core/charts/seats';
import { partyTotalsOf, type VoteMember } from '@congress/core/votes';
import { ChartFrame, Legend, legendOf } from './core';
import { SceneSvg } from './draw';

// The seat chart of a roll call (geometry in @congress/core/charts/seats): one circle per
// member in a half circle, its legend below, and the party totals as a data table. Draws
// nothing when no member voted yes or no (no members, a quorum call, a Speaker election).

export function SeatChart({ members }: { members: VoteMember[] }) {
  const rows = useMemo(() => partyTotalsOf(members), [members]);
  if (!hasYesOrNo(rows)) return null;
  // The swatches follow the marks: 3px rings the page shows through, a small dot for gray.
  const legend = legendOf(seatLegend(rows), 3).map(([color, text, style]): [string, string, React.CSSProperties?] => {
    if (color === 'var(--muted)') return [color, text, { width: 7, height: 7 }];
    return style ? ['transparent', text, style] : [color, text];
  });
  return (
    <div className="seat-chart">
      <ChartFrame name="vote-seats" draw={(w) => <SceneSvg name="vote-seats" scene={seatScene(rows, w)} />} table={() => seatTable(rows)} />
      <Legend items={legend} />
    </div>
  );
}
