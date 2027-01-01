import { useMemo } from 'react';
import { View } from 'react-native';
import { hasYesOrNo, seatLegend, seatScene, seatTable } from '@congress/core/charts/seats';
import type { LegendItem } from '@congress/core/charts/scene';
import { partyTotalsOf, type VoteMember } from '@congress/core/votes';
import { Text, useTheme } from '@congress/ui/native';
import { resolveColor } from './colors';
import { ChartBox, useChartWidth } from './frame';

// The seat chart of a roll call (the web's components/charts/seats.tsx, geometry in
// @congress/core/charts/seats): one circle per member in a half circle, its legend below,
// and the party totals behind "View as table". Draws nothing when no member voted yes or
// no (no members, a quorum call, a Speaker election).

export function SeatChart({ members }: { members: VoteMember[] }) {
  const rows = useMemo(() => partyTotalsOf(members), [members]);
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? seatScene(rows, w) : null), [rows, w]);
  if (!hasYesOrNo(rows)) return null;
  return <ChartBox scene={scene} onLayout={onLayout} table={() => seatTable(rows)} legend={<SeatLegend items={seatLegend(rows)} />} />;
}

// Centred, with swatches that follow the marks: 14pt dots and 3pt rings, a small dot for
// gray. Its text grows with the system size, past the chart text's cap, and wraps. The chart's label says the
// same, so screen readers skip it.
function SeatLegend({ items }: { items: LegendItem[] }) {
  const t = useTheme();
  return (
    <View
      testID="seat-legend"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20, rowGap: 8, marginTop: 14, marginBottom: 6 }}
    >
      {items.map((it) => {
        const c = resolveColor(it.color, t.colors);
        const size = it.color === 'var(--muted)' ? 7 : 14;
        return (
          <View key={it.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
            <View style={[{ width: size, height: size, borderRadius: size / 2 }, it.shape === 'ring' ? { borderWidth: 3, borderColor: c } : { backgroundColor: c }]} />
            <Text token="small" style={{ flexShrink: 1 }}>
              {it.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
