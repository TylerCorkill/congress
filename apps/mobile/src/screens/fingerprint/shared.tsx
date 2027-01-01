import { useMemo } from 'react';
import { View } from 'react-native';
import { congressBuckets, monthBuckets, reachRows, type FPItem } from '@congress/core/fingerprint';
import { Text, useTheme } from '@congress/ui/native';
import { BarRows, CongressBars, MonthBars } from '~/charts';

// The legislative fingerprint's charts, shared by a member's screen and the group screens
// (/fingerprint/{congress}); the web's apps/web/components/fingerprint/shared.tsx.

// "Where they stand" and the bills over time, side by side when wide: under the subject
// bars on a member's screen. With congress null (a member's whole career), the time chart has
// one bar per Congress, and onCongress makes those bars pick that Congress.
export function StandingCharts({ items, congress, now, onCongress }: { items: FPItem[]; congress: number | null; now: number; onCongress?: (congress: number) => void }) {
  const t = useTheme();
  const reach = useMemo(() => reachRows(items), [items]);
  const perCongress = useMemo(() => (congress == null ? congressBuckets(items) : []), [items, congress]);
  const months = useMemo(() => (congress == null ? [] : monthBuckets(items, congress, now)), [items, congress, now]);
  return (
    <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 24, marginTop: 8 }}>
      <View style={{ flex: t.wide ? 1 : undefined, gap: 8, minWidth: 0 }}>
        <Text token="control" weight={600} accessibilityRole="header">
          Where they stand
        </Text>
        <BarRows rows={reach} max={items.length} />
      </View>
      <View style={{ flex: t.wide ? 1 : undefined, gap: 8, minWidth: 0 }}>
        <Text token="control" weight={600} accessibilityRole="header">
          {congress == null ? 'Introduced per Congress' : 'Introduced per month'}
        </Text>
        {congress == null ? <CongressBars rows={perCongress} onPick={onCongress} /> : <MonthBars months={months} />}
      </View>
    </View>
  );
}
