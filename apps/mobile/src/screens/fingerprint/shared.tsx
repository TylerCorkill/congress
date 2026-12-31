import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { areaTiles } from '@congress/core/charts/fingerprint';
import { congressBuckets, monthBuckets, reachRows, type FPItem } from '@congress/core/fingerprint';
import { ordinal } from '@congress/core/format';
import { Text, useTheme } from '@congress/ui/native';
import { BarRows, CongressBars, MonthBars, Treemap } from '~/charts';

// The legislative fingerprint's charts, shared by a member's screen and the group screens
// (/fingerprint/{congress}); the web's apps/web/components/fingerprint/shared.tsx. The
// treemap, then "Where they stand" and "Introduced per month" (or per Congress, for a
// member's whole career, whose bars pick that Congress through onCongress).

export function FingerprintCharts({
  items,
  congress,
  now,
  picked,
  onPick,
  split = false,
  height,
  scopeNote = 'this Congress’s',
  extra,
  onCongress,
}: {
  items: FPItem[];
  congress: number | null;
  now: number;
  picked: string | null;
  onPick: (area: string) => void;
  split?: boolean;
  height?: number;
  scopeNote?: string;
  extra?: ReactNode;
  onCongress?: (congress: number) => void;
}) {
  const tiles = useMemo(() => areaTiles(items, { split, scopeNote }), [items, split, scopeNote]);
  return (
    <>
      <Treemap tiles={tiles} selected={picked} onPick={onPick} height={height} label={`Bills by policy area, ${congress == null ? 'all congresses' : `${ordinal(congress)} Congress`}`} />
      {extra}
      <StandingCharts items={items} congress={congress} now={now} onCongress={onCongress} />
    </>
  );
}

// "Where they stand" and the bills over time, side by side when wide: under the treemap
// here, and under the subject bars on a member's screen.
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
