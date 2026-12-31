import { useMemo } from 'react';
import { Text, View } from 'react-native';
import {
  AMENDMENT_LEGEND,
  partyBars,
  progressScene,
  progressTable,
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
import { useLargeText } from '@congress/ui/native';
import { useTheme } from '~/theme';
import { useChartFontScale } from './draw';
import { ChartBox, Legend, useChartWidth } from './frame';

// The bill page's charts on native, with the web's props (apps/web/components/charts/
// billCharts.tsx; geometry in @congress/core/charts/bill). Build their data with
// progressData() and supportData() / voteChartRow() from the same module.

// The web's bg-dem / bg-rep / bg-ind (party tags' colours, not the chart marks').
const PARTY_BG = { D: 'dem', R: 'rep', I: 'ind' } as const;

export const AmendmentLegend = () => <Legend items={AMENDMENT_LEGEND} />;

export function ProgressChart({ rows, actions, amendments }: ProgressProps) {
  const [w, onLayout] = useChartWidth();
  const textScale = useChartFontScale();
  const scene = useMemo(() => (w ? progressScene({ rows, actions, amendments }, w, textScale) : null), [rows, actions, amendments, w, textScale]);
  return <ChartBox scene={scene} onLayout={onLayout} onPage table={() => progressTable({ rows, actions, amendments })} />;
}

export function SupportChart({ events, start, end }: SupportProps) {
  const [w, onLayout] = useChartWidth();
  const textScale = useChartFontScale();
  const scene = useMemo(() => (w ? supportScene({ events, start, end }, w, textScale) : null), [events, start, end, w, textScale]);
  if (!events.length) return null;
  // No legend: the chart names each line at its end.
  return <ChartBox scene={scene} onLayout={onLayout} onPage table={() => supportTable({ events, start, end })} />;
}

export function VoteChart({ votes, onSelect }: { votes: VoteChartRow[]; onSelect: (i: number) => void }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? voteScene({ votes }, w) : null), [votes, w]);
  return (
    <>
      <Legend items={voteLegend({ votes })} />
      <ChartBox scene={scene} onLayout={onLayout} onPage onPick={onSelect} table={() => voteTable({ votes })} />
    </>
  );
}

/** "Support by party": one stacked bar of supporters by party, then a bar per party (the web's PartyBars in views/bill/charts.tsx). */
export function PartyBars({ counts, total }: { counts: Partial<Record<PartyKey, number>>; total: number }) {
  const t = useTheme();
  // With large text the names and counts take a line of their own, above the bar.
  const large = useLargeText();
  const { label, rows } = partyBars(counts, total);
  const text = [t.text('small'), { color: t.colors.text }];
  return (
    <View style={{ gap: 10 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', height: 14, gap: 2, overflow: 'hidden' }}>
        {rows.map((r) => (
          <View key={r.party} style={{ flexBasis: 0, flexGrow: r.share, backgroundColor: t.colors[PARTY_BG[r.party]] }} />
        ))}
      </View>
      {rows.map((r) => {
        const bar = (
          <View style={{ flex: large ? undefined : 1, flexDirection: 'row', height: 10 }}>
            <View style={{ width: `${r.of * 100}%`, backgroundColor: t.colors[PARTY_BG[r.party]] }} />
          </View>
        );
        const n = <Text style={[t.text('small'), { color: t.colors.muted, minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{r.n.toLocaleString('en-US')}</Text>;
        return (
          <View key={r.party} style={large ? { gap: 4 } : { flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${r.name}: ${r.n}`}>
            {large ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 }}>
                  <Text style={text}>{r.name}</Text>
                  {n}
                </View>
                {bar}
              </>
            ) : (
              <>
                <Text style={[text, { width: 110 }]}>{r.name}</Text>
                {bar}
                {n}
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}
