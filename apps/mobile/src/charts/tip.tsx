import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hintAction, type Tip, type TipText } from '@congress/core/charts/scene';
import { useTheme } from '~/theme';
import { resolveColor } from './colors';

// Tap-to-inspect, the app's stand-in for the web's hover tooltip (one rule everywhere):
// - tapping a chart mark shows its tip next to the finger, kept on screen (flipped like the
//   web's TooltipLayer);
// - when the mark leads somewhere (the web's click: open a vote, list a tile's bills), the
//   tip has a button for it, labelled from the web's hint ("Click to open" → "Open");
// - any touch outside the tip (another mark, the chart's blank space, a scroll, the tab
//   bar) hides it, and so does navigating.
// One tip at a time, drawn above everything by <ChartTipLayer> (src/providers.tsx).

export type TipState = { owner: number; tip: Tip; x: number; y: number; action?: () => void };

let current: TipState | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Show `tip` at (x, y) in window coordinates; `owner` is the chart showing it. */
export function showChartTip(next: TipState) {
  current = next;
  emit();
}
/** Hide the tip (only if `owner` shows it, when given). */
export function hideChartTip(owner?: number) {
  if (!current || (owner != null && current.owner !== owner)) return;
  current = null;
  emit();
}
/** The tip shown now (null: none). */
export const useChartTip = () => useSyncExternalStore(subscribe, () => current);

let ids = 0;
/** A stable id for a chart, to own its tip. */
export function useChartId() {
  const [id] = useState(() => ++ids);
  return id;
}

// The tip's window rectangle, so a touch inside it (its button) doesn't hide it.
let tipRect: LayoutRectangle | null = null;

/** Wraps the app: draws the tip above the screens and hides it on any touch outside it. */
export function ChartTipLayer({ children }: { children: ReactNode }) {
  const tip = useChartTip();
  const pathname = usePathname();
  useEffect(() => hideChartTip(), [pathname]);
  return (
    <View
      style={styles.fill}
      onTouchStart={(e) => {
        const r = tipRect;
        const { pageX: x, pageY: y } = e.nativeEvent;
        if (current && !(r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height)) hideChartTip();
      }}
    >
      {children}
      {tip && <TipCard key={`${tip.owner}:${tip.x}:${tip.y}`} state={tip} />}
    </View>
  );
}

function TipCard({ state }: { state: TipState }) {
  const t = useTheme();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => () => void (tipRect = null), []);

  // Right of the finger like the web's, flipped left when it would leave the screen; above
  // it (a finger hides what is below), flipped below when there is no room.
  const pos = (() => {
    if (!size) return { left: 0, top: 0 };
    const gap = 14;
    let left = state.x + gap;
    let top = state.y - gap - 8 - size.h;
    if (left + size.w > win.width - 8) left = state.x - gap - size.w;
    if (top < insets.top + 8) top = Math.min(state.y + gap + 8, win.height - insets.bottom - 8 - size.h);
    return { left: Math.max(8, Math.min(left, win.width - 8 - size.w)), top: Math.max(insets.top + 8, top) };
  })();
  const muted = { color: t.colors.muted };
  const small = t.text('small');
  const runs = (r: TipText, base: object) =>
    typeof r === 'string' ? r : r.map((x, i) => (typeof x === 'string' ? x : <Text key={i} style={[base, t.text('small', { weight: 700 })]}>{x.b}</Text>));

  return (
    <View
      ref={ref}
      accessibilityViewIsModal={false}
      accessibilityLiveRegion="polite"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size || size.w !== width || size.h !== height) setSize({ w: width, h: height });
        ref.current?.measureInWindow((x, y, w, h) => (tipRect = { x, y, width: w, height: h }));
      }}
      style={[
        styles.card,
        {
          ...pos,
          maxWidth: Math.min(340, win.width - 16),
          opacity: size ? 1 : 0,
          backgroundColor: t.colors.surface,
          borderColor: t.colors.border,
          borderRadius: t.radii.card,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
        },
      ]}
    >
      {state.tip.map((b, i) => {
        if ('head' in b) return <Text key={i} style={[small, { color: t.colors.text }]}>{runs(b.head, small)}</Text>;
        if ('text' in b)
          return (
            <Text key={i} style={[small, b.muted ? [muted, { marginTop: 3 }] : { color: t.colors.text }]}>
              {runs(b.text, small)}
            </Text>
          );
        if ('list' in b)
          return (
            <View key={i} style={{ marginTop: 4, gap: 2 }}>
              {b.list.map((li, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 6 }}>
                  <Text style={[small, { color: t.colors.text }]}>•</Text>
                  <Text style={[small, { color: t.colors.text, flexShrink: 1 }]}>{runs(li, small)}</Text>
                </View>
              ))}
            </View>
          );
        if ('table' in b)
          return (
            <View key={i} style={{ marginTop: 4 }}>
              {b.table.map(([color, first, ...rest], j) => (
                <View key={j} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexGrow: 1 }}>
                    {color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: resolveColor(color, t.colors) }} /> : null}
                    <Text style={[small, { color: t.colors.text }]}>{first}</Text>
                  </View>
                  {rest.map((c, k) => (
                    <Text key={k} style={[small, { color: t.colors.text, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>
                      {c}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          );
        return null; // hint: the action button below says it
      })}
      {state.action && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const run = state.action!;
            hideChartTip();
            run();
          }}
          style={({ pressed }) => ({
            marginTop: 8,
            minHeight: 36,
            alignSelf: 'flex-start',
            justifyContent: 'center',
            paddingHorizontal: 12,
            borderRadius: t.radii.control,
            backgroundColor: t.colors.accent,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Text style={[t.text('control', { weight: 500 }), { color: t.colors.onAccent }]}>{hintAction(state.tip)} →</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingVertical: 8, zIndex: 50, elevation: 8 },
});
