import { View, type StyleProp, type ViewStyle } from 'react-native';
import { barWidth, type DivergingBarsProps, type DivergingRow } from './DivergingBars.types';
import { textOf } from './native/label';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';

// Native DivergingBars (DivergingBars.tsx): the left count grows leftward from the middle
// column, the right one rightward, on one shared scale. Each row is one accessibility
// element read as "Health: Democrats 12, Republicans 8".
export type { DivergingBarsProps, DivergingRow };

export function DivergingBars({ rows, leftLabel, rightLabel, middleLabel = '', leftColor, rightColor, caption, style }: DivergingBarsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const max = Math.max(1, ...rows.map((r) => Math.max(r.left, r.right)));
  const left = t.color(leftColor);
  const right = t.color(rightColor);
  const head = { token: 'label', tone: 'muted', caps: true, maxFontSizeMultiplier: maxScale.chart } as const;
  const side = { flex: 38 } as const;
  const mid = { flex: 24, paddingHorizontal: 8 } as const;
  return (
    <View accessibilityLabel={caption} style={style}>
      <View style={{ flexDirection: 'row', paddingBottom: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text {...head} style={[side, { textAlign: 'right' }]}>
          {leftLabel}
        </Text>
        <Text {...head} style={[mid, { textAlign: 'center' }]}>
          {middleLabel}
        </Text>
        <Text {...head} style={side}>
          {rightLabel}
        </Text>
      </View>
      {rows.map((r) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${textOf(r.label)}: ${textOf(leftLabel)} ${r.left.toLocaleString('en-US')}, ${textOf(rightLabel)} ${r.right.toLocaleString('en-US')}`}
          style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}
        >
          <View style={[side, { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }]}>
            <Text token="control" tone="muted" num maxFontSizeMultiplier={maxScale.chart}>
              {r.left.toLocaleString('en-US')}
            </Text>
            <View style={{ flex: 1, height: 14, flexDirection: 'row', justifyContent: 'flex-end' }}>
              <View style={{ width: `${barWidth(r.left, max)}%`, height: '100%', backgroundColor: left, borderTopLeftRadius: 2, borderBottomLeftRadius: 2 }} />
            </View>
          </View>
          <Text token="control" style={[mid, { textAlign: 'center' }]} maxFontSizeMultiplier={maxScale.chart}>
            {r.label}
          </Text>
          <View style={[side, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
            <View style={{ flex: 1, height: 14, flexDirection: 'row' }}>
              <View style={{ width: `${barWidth(r.right, max)}%`, height: '100%', backgroundColor: right, borderTopRightRadius: 2, borderBottomRightRadius: 2 }} />
            </View>
            <Text token="control" tone="muted" num maxFontSizeMultiplier={maxScale.chart}>
              {r.right.toLocaleString('en-US')}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
