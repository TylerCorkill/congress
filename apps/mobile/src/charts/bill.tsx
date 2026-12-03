import { useMemo } from 'react';
import { Text, View } from 'react-native';
import {
  AMENDMENT_LEGEND,
  partyBars,
  progressScene,
  progressTable,
  supportLegend,
  supportScene,
  supportTable,
  voteLegend,
  voteScene,
  voteTable,
  type ProgressProps,
  type SupportProps,
  type VoteChartRow,
} from '@congress/core/charts/bill';
import type { PartyKey } from '@congress/core/format';
import { useTheme } from '~/theme';
import { ChartBox, Legend, useChartWidth } from './frame';

// The bill page's charts on native, with the web's props (apps/web/components/charts/
// billCharts.tsx; geometry in @congress/core/charts/bill). Build their data with
// progressData() and supportData() / voteChartRow() from the same module.

// The web's bg-dem / bg-rep / bg-ind (party tags' colours, not the chart marks').
const PARTY_BG = { D: 'dem', R: 'rep', I: 'ind' } as const;

export const AmendmentLegend = () => <Legend items={AMENDMENT_LEGEND} />;

export function ProgressChart({ rows, actions, amendments }: ProgressProps) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? progressScene({ rows, actions, amendments }, w) : null), [rows, actions, amendments, w]);
  return <ChartBox scene={scene} onLayout={onLayout} table={() => progressTable({ rows, actions, amendments })} />;
}

export function SupportChart({ events, start, end }: SupportProps) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? supportScene({ events, start, end }, w) : null), [events, start, end, w]);
  if (!events.length) return null;
  return (
    <>
      <Legend items={supportLegend({ events, start, end })} />
      <ChartBox scene={scene} onLayout={onLayout} table={() => supportTable({ events, start, end })} />
    </>
  );
}

export function VoteChart({ votes, onSelect }: { votes: VoteChartRow[]; onSelect: (i: number) => void }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? voteScene({ votes }, w) : null), [votes, w]);
  return (
    <>
      <Legend items={voteLegend({ votes })} />
      <ChartBox scene={scene} onLayout={onLayout} onPick={onSelect} table={() => voteTable({ votes })} />
    </>
  );
}

/** "Support by party": one stacked bar of supporters by party, then a bar per party (the web's PartyBars in views/bill/charts.tsx). */
export function PartyBars({ counts, total }: { counts: Partial<Record<PartyKey, number>>; total: number }) {
  const t = useTheme();
  const { label, rows } = partyBars(counts, total);
  return (
    <View style={{ gap: 10 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', height: 14, borderRadius: t.radii.tag, overflow: 'hidden', backgroundColor: t.colors.surface2 }}>
        {rows.map((r) => (
          <View key={r.party} style={{ width: `${r.share * 100}%`, backgroundColor: t.colors[PARTY_BG[r.party]] }} />
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.party} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${r.name}: ${r.n}`}>
          <Text style={[t.text('small'), { color: t.colors.text, width: 110 }]}>{r.name}</Text>
          <View style={{ flex: 1, height: 10, borderRadius: 2, backgroundColor: t.colors.surface2 }}>
            <View style={{ width: `${r.of * 100}%`, height: '100%', borderRadius: 2, backgroundColor: t.colors[PARTY_BG[r.party]] }} />
          </View>
          <Text style={[t.text('small'), { color: t.colors.muted, width: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{r.n}</Text>
        </View>
      ))}
    </View>
  );
}
