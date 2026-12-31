import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { barMax, barWidth, type DivergingBarsProps, type DivergingRow } from './DivergingBars.types';
import { textOf } from './native/label';
import { Text } from './native/Text';
import { maxScale, useLargeText, useTheme } from './native/theme';

// Native DivergingBars (DivergingBars.tsx): the left count grows leftward from the middle
// column, the right one rightward, on one shared scale (on a phone, or with large text, the
// label sits over the two bars, which meet in the middle). Each row is one accessibility
// element read as "Health: Democrats 12, Republicans 8".
export type { DivergingBarsProps, DivergingRow };

const BAR = 14;
// a tabular digit at the small type's 16 points
const DIGIT = 9.5;

export function DivergingBars({ rows, leftLabel, rightLabel, middleLabel = '', leftColor, rightColor, caption, style }: DivergingBarsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const large = useLargeText();
  const beside = t.wide && !large;
  const cap = maxScale.chart;
  const max = barMax(rows);
  // every count gets the room of the longest one, so all the bars share a scale
  const room = Math.ceil(max.toLocaleString('en-US').length * DIGIT * Math.min(cap, Math.max(1, useWindowDimensions().fontScale)));
  const head = { token: 'small', weight: 700, maxFontSizeMultiplier: cap } as const;
  const side = { flex: beside ? 38 : 1, flexDirection: 'row', alignItems: 'center', gap: 6 } as const;
  const mid = { flex: 24, paddingHorizontal: 8 } as const;
  const bar = (n: number, color: string, end: 'flex-start' | 'flex-end') => (
    <View style={{ flex: 1, height: BAR, flexDirection: 'row', justifyContent: end }}>
      {n > 0 && <View style={{ width: `${barWidth(n, max)}%`, minWidth: 2, height: '100%', backgroundColor: t.color(color) }} />}
    </View>
  );
  const count = (n: number, align: 'left' | 'right') => (
    <Text token="small" tone="muted" num maxFontSizeMultiplier={cap} style={{ minWidth: room, textAlign: align }}>
      {n.toLocaleString('en-US')}
    </Text>
  );
  return (
    <View accessibilityLabel={caption} style={style}>
      <View style={{ flexDirection: 'row', gap: beside ? 0 : 4, paddingBottom: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {/* over their counts: at the middle column beside it, at the outer edges when stacked */}
        <Text {...head} style={{ flex: beside ? 38 : 1, textAlign: beside ? 'right' : 'left' }}>
          {leftLabel}
        </Text>
        {beside && (
          <Text {...head} style={[mid, { textAlign: 'center' }]}>
            {middleLabel}
          </Text>
        )}
        <Text {...head} style={{ flex: beside ? 38 : 1, textAlign: beside ? 'left' : 'right' }}>
          {rightLabel}
        </Text>
      </View>
      {rows.map((r) => {
        const leftSide = (
          <View style={side}>
            {count(r.left, 'right')}
            {bar(r.left, leftColor, 'flex-end')}
          </View>
        );
        const rightSide = (
          <View style={side}>
            {bar(r.right, rightColor, 'flex-start')}
            {count(r.right, 'left')}
          </View>
        );
        const name = (
          <Text token="small" style={[{ textAlign: 'center' }, beside && mid]} maxFontSizeMultiplier={cap}>
            {r.label}
          </Text>
        );
        return (
          <View
            key={r.key}
            accessible
            accessibilityLabel={`${textOf(r.label)}: ${textOf(leftLabel)} ${r.left.toLocaleString('en-US')}, ${textOf(rightLabel)} ${r.right.toLocaleString('en-US')}`}
            style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.colors.border }}
          >
            {beside ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {leftSide}
                {name}
                {rightSide}
              </View>
            ) : (
              // Phone: the label over the two bars, which meet in the middle.
              <View style={{ gap: 4 }}>
                {name}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  {leftSide}
                  {rightSide}
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
