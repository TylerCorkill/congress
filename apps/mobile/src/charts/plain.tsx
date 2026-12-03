import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { divergingScale, quantileStep, shareAt, sharePct, STATE_STEPS, type StateTileData } from '@congress/core/charts/fingerprint';
import { useTheme } from '~/theme';
import { resolveColor } from './colors';

// Native counterparts of @congress/ui's plain-HTML charts (DivergingBars, ShareBars,
// StateTileMap: the fingerprint panels), with their props. Their math is in
// @congress/core/charts/fingerprint. When #27 gives @congress/ui native implementations,
// these can move there as DivergingBars.native.tsx etc.

export type DivergingRow = { key: string; label: ReactNode; left: number; right: number };

/** Two counts per row, back to back from a middle label column (Democrats against Republicans). */
export function DivergingBars({
  rows,
  leftLabel,
  rightLabel,
  middleLabel = '',
  leftColor,
  rightColor,
  caption,
}: {
  rows: DivergingRow[];
  leftLabel: ReactNode;
  rightLabel: ReactNode;
  middleLabel?: ReactNode;
  leftColor: string;
  rightColor: string;
  caption?: string;
}) {
  const t = useTheme();
  const at = divergingScale(rows);
  const head = [t.text('label'), { color: t.colors.muted, textTransform: 'uppercase' as const }];
  const num = [t.text('small'), { color: t.colors.muted, fontVariant: ['tabular-nums' as const], minWidth: 28 }];
  return (
    <View accessibilityLabel={caption} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[head, { flex: 1, textAlign: 'right' }]}>{leftLabel}</Text>
        <Text style={[head, { flex: 1.1, textAlign: 'center' }]}>{middleLabel}</Text>
        <Text style={[head, { flex: 1 }]}>{rightLabel}</Text>
      </View>
      {rows.map((r) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${typeof r.label === 'string' ? r.label : r.key}: ${leftLabel} ${r.left.toLocaleString()}, ${rightLabel} ${r.right.toLocaleString()}`}
          style={{ flexDirection: 'row', alignItems: 'center' }}
        >
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={num}>{r.left.toLocaleString()}</Text>
            <View style={{ flex: 1, height: 14, flexDirection: 'row', justifyContent: 'flex-end' }}>
              <View style={{ width: `${at(r.left) * 100}%`, backgroundColor: resolveColor(leftColor, t.colors), borderTopLeftRadius: 2, borderBottomLeftRadius: 2 }} />
            </View>
          </View>
          <Text style={[t.text('small'), { color: t.colors.text, flex: 1.1, textAlign: 'center', paddingHorizontal: 6 }]}>{r.label}</Text>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ flex: 1, height: 14, flexDirection: 'row' }}>
              <View style={{ width: `${at(r.right) * 100}%`, backgroundColor: resolveColor(rightColor, t.colors), borderTopRightRadius: 2, borderBottomRightRadius: 2 }} />
            </View>
            <Text style={[num, { textAlign: 'right' }]}>{r.right.toLocaleString()}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export type ShareRow = { key: string; label: ReactNode; value: number; mark?: number; text?: ReactNode };

/** Shares as bars, each with an optional reference tick (a party's share against 50%). */
export function ShareBars({ rows, color, scale = 1 }: { rows: ShareRow[]; color: string; scale?: number }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {rows.map((r) => (
        <View key={r.key} style={{ gap: 4 }} accessible accessibilityLabel={`${typeof r.label === 'string' ? r.label : r.key}: ${sharePct(r.value)}${r.mark != null ? `, reference ${sharePct(r.mark)}` : ''}`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Text style={[t.text('control'), { color: t.colors.text, flexShrink: 1 }]}>{r.label}</Text>
            {r.text ?? <Text style={[t.text('control', { weight: 600 }), { color: t.colors.text, fontVariant: ['tabular-nums'] }]}>{sharePct(r.value)}</Text>}
          </View>
          <View style={{ height: 14, borderRadius: 2, backgroundColor: t.colors.surface2 }}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${shareAt(r.value, scale) * 100}%`, borderRadius: 2, backgroundColor: resolveColor(color, t.colors) }} />
            {r.mark != null && <View style={{ position: 'absolute', top: -4, bottom: -4, width: 2, marginLeft: -1, left: `${shareAt(r.mark, scale) * 100}%`, backgroundColor: t.colors.text }} />}
          </View>
        </View>
      ))}
    </View>
  );
}

export type StateTile = StateTileData;

/** A tile grid map: one square per state on a 12 × 8 grid, shaded on the blue ramp by rank.
 *  A tile with href opens it (through the app's Navigator). Narrow screens scroll it sideways. */
export function StateTileMap({ tiles, legend = ['Fewer', 'More'], 'aria-label': ariaLabel }: { tiles: StateTile[]; legend?: [ReactNode, ReactNode]; 'aria-label': string }) {
  const t = useTheme();
  const nav = useNavigator();
  const [w, setW] = useState(0);
  const sorted = tiles
    .map((x) => x.value)
    .filter((v): v is number => v != null)
    .sort((a, b) => a - b);
  const gap = 4;
  const size = Math.max(40, Math.floor((Math.min(w || 0, 880) - 11 * gap) / 12));
  return (
    <View style={{ gap: 12 }} onLayout={(e: LayoutChangeEvent) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={ariaLabel}>
        <View style={{ width: 12 * size + 11 * gap, height: 8 * size + 7 * gap }}>
          {tiles.map((tile) => {
            const [bg, fg] = tile.value == null ? [t.colors.surface2, t.colors.muted] : STATE_STEPS[quantileStep(tile.value, sorted)].map((c) => resolveColor(c, t.colors)!);
            const shown = tile.value == null ? '—' : (tile.text ?? tile.value.toLocaleString());
            const style = {
              position: 'absolute' as const,
              left: (tile.col - 1) * (size + gap),
              top: (tile.row - 1) * (size + gap),
              width: size,
              height: size,
              borderRadius: t.radii.tag,
              backgroundColor: bg,
              alignItems: 'center' as const,
              justifyContent: 'center' as const,
              borderWidth: tile.current ? 2 : 0,
              borderColor: t.colors.text,
            };
            const body = (
              <>
                <Text style={[t.text('small', { weight: 700 }), { color: fg, lineHeight: 16 }]}>{tile.code}</Text>
                <Text style={[t.text('caption', { weight: 400 }), { color: fg }]}>{shown}</Text>
              </>
            );
            const a11y = `${tile.code} ${tile.value == null ? '' : shown}. ${tile.label}`;
            return tile.href ? (
              <Pressable
                key={tile.code}
                accessibilityRole="link"
                accessibilityLabel={a11y}
                accessibilityState={{ selected: !!tile.current }}
                onPress={() => nav.push(tile.href!)}
                style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
              >
                {body}
              </Pressable>
            ) : (
              <View key={tile.code} accessible accessibilityLabel={a11y} style={style}>
                {body}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[t.text('small'), { color: t.colors.muted }]}>{legend[0]}</Text>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {STATE_STEPS.map(([c]) => (
            <View key={c} style={{ width: 20, height: 10, backgroundColor: resolveColor(c, t.colors) }} />
          ))}
        </View>
        <Text style={[t.text('small'), { color: t.colors.muted }]}>{legend[1]}</Text>
      </View>
    </View>
  );
}
