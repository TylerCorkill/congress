import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { DataTable, LegendItem, Scene } from '@congress/core/charts/scene';
import { MIN_TOUCH } from '@congress/ui/native';
import { useTheme } from '~/theme';
import { resolveColor } from './colors';
import { SceneView, useChartFontScale } from './draw';
import { hideChartTip } from './tip';

// A chart's frame on native: the web's ChartFrame (apps/web/components/charts/core.tsx)
// with onLayout in place of the ResizeObserver. The chart draws at the measured width; the
// drawing is one accessible image whose label is the scene's summary, and a "View as
// table" toggle below it shows the same data as rows (the web has the same table behind a
// focus-only button).

/** The chart width from onLayout (0 until measured); a width change hides an open tip. */
export function useChartWidth() {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const nw = Math.floor(e.nativeEvent.layout.width);
    if (nw && nw !== w) {
      hideChartTip();
      setW(nw);
    }
  };
  return [w, onLayout] as const;
}

/** A measured chart: `scene` (null until there is a width) drawn as one accessible image,
 *  then `legend` and the "View as table" toggle. */
export function ChartBox<P>({
  scene,
  onLayout,
  onPick,
  table,
  legend,
  onPage,
}: {
  scene: Scene<P> | null;
  onLayout: (e: LayoutChangeEvent) => void;
  onPick?: (pick: P) => void;
  table?: () => DataTable;
  /** Drawn between the chart and the toggle. */
  legend?: ReactNode;
  /** The chart sits on the page background, not on a card. */
  onPage?: boolean;
}) {
  return (
    <View style={{ marginTop: 6, gap: 6 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={scene?.label}
        accessibilityHint={table ? 'View as table, below, lists the same data.' : undefined}
        style={{ minHeight: 40 }}
        onLayout={onLayout}
      >
        {scene && <SceneView scene={scene} onPick={onPick} onPage={onPage} />}
      </View>
      {legend}
      {table && <TableToggle table={table} />}
    </View>
  );
}

/** "View as table" and the table it opens, for a chart or for a drawing with no ChartBox. */
export function TableToggle({ table }: { table: () => DataTable }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ChartToggle text={open ? 'Hide table' : 'View as table'} open={open} onPress={() => setOpen(!open)} />
      {open && <DataTableView table={table()} />}
    </>
  );
}

/** A chart's show/hide control: underlined text, at least 44pt tall. */
export function ChartToggle({ text, open, onPress }: { text: string; open: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: MIN_TOUCH, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={[t.text('small'), { color: t.colors.accent, textDecorationLine: 'underline' }]}>{text}</Text>
    </Pressable>
  );
}

export function DataTableView({ table }: { table: DataTable }) {
  const t = useTheme();
  const cell = t.text('small');
  const cols = table.columns.length;
  // A wide table scrolls sideways; narrow ones fill the width.
  const minW = cols > 3 ? cols * 110 : undefined;
  return (
    <View accessibilityLabel={table.caption} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border }}>
      <ScrollView horizontal={!!minW} scrollEnabled={!!minW}>
        {/* A definite width, or the flex cells size to their text and the columns don't line up. */}
        <View style={{ width: minW, flexGrow: 1 }}>
          <View accessibilityRole="header" style={[styles.row, { borderBottomWidth: 1, borderBottomColor: t.colors.borderStrong }]}>
            {table.columns.map((c, i) => (
              <Text key={i} style={[cell, styles.cell, { color: t.colors.text, textAlign: table.numeric?.[i] ? 'right' : 'left' }, t.text('small', { weight: 700 }), i === 0 && styles.first]}>
                {c}
              </Text>
            ))}
          </View>
          {table.rows.map((r, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={r.map((c, j) => `${table.columns[j]}: ${typeof c === 'number' ? c.toLocaleString() : c}`).join(', ')}
              style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border }]}
            >
              {r.map((c, j) => (
                <Text
                  key={j}
                  style={[cell, styles.cell, { color: t.colors.text, textAlign: table.numeric?.[j] ? 'right' : 'left' }, table.numeric?.[j] && { fontVariant: ['tabular-nums'] }, j === 0 && styles.first]}
                >
                  {typeof c === 'number' ? c.toLocaleString() : c}
                </Text>
              ))}
            </View>
          ))}
          {!table.rows.length && <Text style={[cell, { color: t.colors.muted, paddingVertical: 8 }]}>No data.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

/** The web's chart legend: a swatch (dot, or ring for an outline) and its text per item. */
export function Legend({ items }: { items: LegendItem[] }) {
  const t = useTheme();
  const size = 10 * useChartFontScale();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map((it) => {
        const c = resolveColor(it.color, t.colors);
        return (
          <View key={it.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {it.shape === 'cross' ? (
              <View testID="cross" style={{ width: size, height: size, justifyContent: 'center' }}>
                {['45deg', '-45deg'].map((turn) => (
                  <View key={turn} style={{ position: 'absolute', width: size * 1.3, left: -size * 0.15, height: 2, backgroundColor: c, transform: [{ rotate: turn }] }} />
                ))}
              </View>
            ) : it.shape === 'square' ? (
              <View testID="square" style={{ width: size * 1.4, height: size * 1.4, backgroundColor: c }} />
            ) : (
              <View style={[{ width: size, height: size, borderRadius: size / 2 }, it.shape === 'ring' ? { borderWidth: 2, borderColor: c } : { backgroundColor: c }]} />
            )}
            <Text style={[t.text('small'), { color: t.colors.muted }]}>{it.text}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  cell: { flex: 1, paddingVertical: 4, paddingHorizontal: 4 },
  first: { flex: 2 },
});
