import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { inText, Text } from './native/Text';
import { textOf } from './native/label';
import { maxScale, useLargeText, useTheme } from './native/theme';
import { shareAt, sharePct, type ShareBarsProps, type ShareRow } from './ShareBars.types';

// Native ShareBars (ShareBars.tsx): label and number on one line with the bar under them
// on a phone, or with large text; label, bar and number in one row on a tablet (theme.wide).
// Each row reads as one element: "Health: 54%". The legend under them says what the tick is.
export { sharePct };
export type { ShareBarsProps, ShareRow };

const BAR = 14;
const TICK = BAR + 8;

export function ShareBars({ rows, color, lineNote, barLabel, scale = 1, style }: ShareBarsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const large = useLargeText();
  const row = t.wide && !large;
  // the legend's swatches grow with its text, up to the chart text's cap
  const grow = Math.min(maxScale.chart, Math.max(1, useWindowDimensions().fontScale));
  const fill = t.color(color);
  const tick = { width: 2, backgroundColor: t.colors.text };
  const cap = maxScale.chart;
  return (
    <View style={style}>
      {rows.map((r, i) => {
        const width = shareAt(r.value, scale);
        const bar = (
          <View style={{ height: BAR, flex: row ? 1 : undefined }}>
            {width > 0 && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${width}%`, minWidth: 2, backgroundColor: fill }} />}
            {r.mark != null && <View style={{ ...tick, position: 'absolute', top: -4, bottom: -4, marginLeft: -1, left: `${shareAt(r.mark, scale)}%` }} />}
          </View>
        );
        const number = (
          <View style={{ width: row ? 112 : undefined, alignItems: 'flex-end', flexShrink: 0 }}>
            {r.text != null ? (
              inText(r.text, { token: 'small', tone: 'muted', num: true, maxFontSizeMultiplier: cap, style: { textAlign: 'right' } })
            ) : (
              <Text token="small" weight={700} num maxFontSizeMultiplier={cap}>
                {sharePct(r.value)}
              </Text>
            )}
          </View>
        );
        const name = <View style={{ flex: row ? undefined : 1, width: row ? 240 : undefined, minWidth: 0 }}>{inText(r.label, { token: 'small', maxFontSizeMultiplier: cap })}</View>;
        return (
          <View
            key={r.key}
            accessible
            accessibilityLabel={`${textOf(r.label)}: ${r.text != null ? textOf(r.text) : sharePct(r.value)}`}
            style={{ gap: 6, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: t.colors.border }}
          >
            {row ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {name}
                {bar}
                {number}
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  {name}
                  {number}
                </View>
                {bar}
              </>
            )}
          </View>
        );
      })}
      {rows.some((r) => r.mark != null) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 4, paddingTop: 8 }}>
          {barLabel ? (
            <View accessible accessibilityLabel={barLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              <View style={{ width: BAR * grow, height: BAR * grow, backgroundColor: fill }} />
              <Text token="caption" tone="muted" maxFontSizeMultiplier={cap} style={{ flexShrink: 1 }}>
                {barLabel}
              </Text>
            </View>
          ) : null}
          <View accessible accessibilityLabel={lineNote} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <View style={{ ...tick, height: TICK * grow }} />
            <Text token="caption" tone="muted" maxFontSizeMultiplier={cap} style={{ flexShrink: 1 }}>
              {lineNote}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}
