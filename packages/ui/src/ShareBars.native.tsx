import { View, type StyleProp, type ViewStyle } from 'react-native';
import { inText, Text } from './native/Text';
import { textOf } from './native/label';
import { maxScale, useTheme } from './native/theme';
import { shareAt, sharePct, type ShareBarsProps, type ShareRow } from './ShareBars.types';

// Native ShareBars (ShareBars.tsx): label and number on one line with the bar under them
// on a phone; label, bar and number in one row on a tablet (theme.wide), like the desktop.
// Each row reads as one element: "Health: 54%".
export { sharePct };
export type { ShareBarsProps, ShareRow };

export function ShareBars({ rows, color, scale = 1, style }: ShareBarsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const fill = t.color(color);
  return (
    <View style={[{ gap: 8 }, style]}>
      {rows.map((r) => {
        const bar = (
          <View style={{ height: 14, borderRadius: 2, backgroundColor: t.colors.surface2, flex: t.wide ? 1 : undefined }}>
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${shareAt(r.value, scale)}%`, borderRadius: 2, backgroundColor: fill }} />
            {r.mark != null && <View style={{ position: 'absolute', top: -4, bottom: -4, width: 2, marginLeft: -1, left: `${shareAt(r.mark, scale)}%`, backgroundColor: t.colors.text }} />}
          </View>
        );
        const number = (
          <View style={{ width: 80, alignItems: 'flex-end' }}>
            {r.text != null ? (
              inText(r.text, { token: 'control', tone: 'muted', num: true, maxFontSizeMultiplier: maxScale.chart, style: { textAlign: 'right' } })
            ) : (
              <Text token="control" weight={600} num maxFontSizeMultiplier={maxScale.chart}>
                {sharePct(r.value)}
              </Text>
            )}
          </View>
        );
        const name = (
          <View style={{ flex: t.wide ? undefined : 1, width: t.wide ? 240 : undefined, minWidth: 0 }}>
            {inText(r.label, { token: 'control', maxFontSizeMultiplier: maxScale.chart })}
          </View>
        );
        return (
          <View key={r.key} accessible accessibilityLabel={`${textOf(r.label)}: ${r.text != null ? textOf(r.text) : sharePct(r.value)}`} style={{ gap: 4 }}>
            {t.wide ? (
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
    </View>
  );
}
