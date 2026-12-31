import { useMemo } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import {
  barRows,
  CALENDAR_SHADES,
  calendarScene,
  calendarTable,
  congressBarsScene,
  congressBarsTable,
  MARGINS_LEGEND,
  marginBarsScene,
  marginBarsTable,
  marginsScene,
  marginsTable,
  monthBarsScene,
  monthBarsTable,
  PARTY_MAP_LEGEND,
  partyMapScene,
  partyMapTable,
  RECORD_LEGEND,
  recordScene,
  recordTable,
  shareBar,
  treemapScene,
  treemapTable,
  type BarRow,
  type CalendarMeeting,
  type CalendarPick,
  type CalendarProps,
  type MarginBar,
  type MarginVote,
  type PartyPoint,
  type RecordIssueBar,
  type Tile,
} from '@congress/core/charts/viz';
import type { LegendItem } from '@congress/core/charts/scene';
import { useTheme } from '~/theme';
import { resolveColor } from './colors';
import { useChartFontScale } from './draw';
import { ChartBox, Legend, useChartWidth } from './frame';

// The Browse, /votes and member/fingerprint charts on native, with the web's props
// (apps/web/components/charts/viz.tsx; geometry in @congress/core/charts/viz).

// ---------- party-line map ----------

export function PartyMap({
  points,
  onSelect,
  label,
  legend = PARTY_MAP_LEGEND,
}: {
  points: PartyPoint[];
  onSelect: (i: number) => void;
  label?: string;
  /** Legend items; null hides it (when the screen shows its own). */
  legend?: LegendItem[] | null;
}) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? partyMapScene({ points, label }, w) : null), [points, label, w]);
  return (
    <>
      {legend && <Legend items={legend} />}
      <ChartBox scene={scene} onLayout={onLayout} onPick={onSelect} table={() => partyMapTable({ points })} />
    </>
  );
}

// ---------- roll-call margins ----------

export function MarginBars({ bars, onSelect, label }: { bars: MarginBar[]; onSelect: (i: number) => void; label?: string }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? marginBarsScene({ bars, label }, w) : null), [bars, label, w]);
  return <ChartBox scene={scene} onLayout={onLayout} onPick={onSelect} table={() => marginBarsTable({ bars })} />;
}

// ---------- labelled bars (plain views, like the web's HTML) ----------

export function BarRows({ rows, selected = null, onPick, max }: { rows: BarRow[]; selected?: string | null; onPick?: (key: string) => void; max?: number }) {
  const t = useTheme();
  const { fontScale } = useWindowDimensions();
  // One width for every count, so the tracks line up whatever the number's length.
  const longest = Math.max(1, ...rows.map((r) => r.n.toLocaleString().length));
  const valueWidth = Math.max(32, longest * 10.5 * Math.min(fontScale, 1.35));
  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      {barRows(rows, max).map((r) => {
        const on = selected === r.key;
        const label = <Text style={[t.text('body', onPick ? { weight: 500 } : undefined), { color: onPick ? t.colors.accent : t.colors.text }]}>{r.label}</Text>;
        return (
          <View key={r.key} style={{ gap: 2 }} accessible={!onPick} accessibilityLabel={`${r.label}: ${r.n.toLocaleString()}${r.note ? `, ${r.note}` : ''}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                {onPick ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${r.label}: ${r.n.toLocaleString()}`}
                    onPress={() => onPick(r.key)}
                    style={({ pressed }) => ({
                      alignSelf: 'flex-start',
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingHorizontal: 8,
                      marginLeft: -8,
                      borderRadius: t.radii.control,
                      backgroundColor: on ? t.colors.accentSoft : pressed ? t.colors.surface2 : 'transparent',
                    })}
                  >
                    {label}
                  </Pressable>
                ) : (
                  label
                )}
              </View>
              <View style={{ width: '35%', minWidth: 60, height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: t.colors.surface2 }}>
                <View style={{ width: `${r.fill * 100}%`, height: '100%', borderRadius: 6, backgroundColor: resolveColor(r.color, t.colors) }} />
              </View>
              <Text style={[t.text('body', { weight: 600 }), { color: t.colors.text, width: valueWidth, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{r.n.toLocaleString()}</Text>
            </View>
            {r.note ? <Text style={[t.text('small'), { color: t.colors.muted }]}>{r.note}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

export function ShareBar({ rows }: { rows: BarRow[] }) {
  const t = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: t.colors.surface2, marginTop: 8, marginBottom: 6 }}
    >
      {shareBar(rows).map((r) => (
        <View key={r.key} style={{ width: `${r.share * 100}%`, backgroundColor: resolveColor(r.color, t.colors) }} />
      ))}
    </View>
  );
}

// ---------- Senate vote margins ----------

export function MarginsChart({ votes, start, end, onSelect }: { votes: MarginVote[]; start: number; end: number; onSelect: (i: number) => void }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? marginsScene({ votes, start, end }, w) : null), [votes, start, end, w]);
  return (
    <>
      <Legend items={MARGINS_LEGEND} />
      <ChartBox scene={scene} onLayout={onLayout} onPage onPick={onSelect} table={() => marginsTable({ votes })} />
    </>
  );
}

// ---------- committee calendar ----------

export function CalendarHeatmap<M extends CalendarMeeting>({ strips, start, weeks, today, onPick }: CalendarProps<M> & { onPick: (p: CalendarPick<M>) => void }) {
  const t = useTheme();
  const shade = 10 * useChartFontScale();
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? calendarScene({ strips, start, weeks, today }, w) : null), [strips, start, weeks, today, w]);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[t.text('small'), { color: t.colors.muted }]}>Fewer</Text>
        {CALENDAR_SHADES.map((s, i) => (
          <View key={i} style={{ width: shade, height: shade, borderRadius: 3, backgroundColor: resolveColor(s.color, t.colors), opacity: s.opacity ?? 1 }} />
        ))}
        <Text style={[t.text('small'), { color: t.colors.muted }]}>More</Text>
      </View>
      <ChartBox scene={scene} onLayout={onLayout} onPage onPick={onPick} table={() => calendarTable({ strips, start, weeks, today })} />
    </>
  );
}

// ---------- Congressional Record pages ----------

export function RecordChart({ issues, onSelect }: { issues: RecordIssueBar[]; onSelect: (i: number) => void }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? recordScene({ issues }, w) : null), [issues, w]);
  return (
    <>
      <Legend items={RECORD_LEGEND} />
      <ChartBox scene={scene} onLayout={onLayout} onPage onPick={onSelect} table={() => recordTable({ issues })} />
    </>
  );
}

// ---------- treemap ----------

export function Treemap({ tiles, selected, onPick, height, label }: { tiles: Tile[]; selected: string | null; onPick: (key: string) => void; height?: number; label?: string }) {
  const [w, onLayout] = useChartWidth();
  const scale = useChartFontScale();
  // Tile names are cut at ~7px a character; larger text cuts sooner.
  const scene = useMemo(() => (w ? treemapScene({ tiles, selected, height, label }, w, 7 * scale) : null), [tiles, selected, height, label, w, scale]);
  return <ChartBox scene={scene} onLayout={onLayout} onPick={onPick} table={() => treemapTable({ tiles })} />;
}

// ---------- monthly counts ----------

export function MonthBars({ months }: { months: { t: number; n: number }[] }) {
  const [w, onLayout] = useChartWidth();
  const scene = useMemo(() => (w ? monthBarsScene({ months }, w) : null), [months, w]);
  return <ChartBox scene={scene} onLayout={onLayout} table={() => monthBarsTable({ months })} />;
}

// ---------- counts per Congress ----------

export function CongressBars({ rows, onPick }: { rows: { congress: number; n: number }[]; onPick?: (congress: number) => void }) {
  const [w, onLayout] = useChartWidth();
  const pickable = !!onPick;
  const scene = useMemo(() => (w ? congressBarsScene({ rows, pickable }, w) : null), [rows, pickable, w]);
  return <ChartBox scene={scene} onLayout={onLayout} onPick={onPick} table={() => congressBarsTable({ rows })} />;
}
