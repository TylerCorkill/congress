import { useState } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { inText, Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';
import { STEP_RAMP, stepOf, type StateTile, type StateTileMapProps } from './StateTileMap.types';
import { ramps } from './tokens.generated';

// Native StateTileMap (StateTileMap.tsx): the same 12 × 8 tile grid shaded on the blue
// ramp by rank. Tiles fill the width down to MIN_TILE, then the grid keeps that size and
// scrolls sideways. A tile with href is a link through the app's Navigator. Each tile reads
// as its code, the number shown and the label ("OR 41. Oregon: 12 bills per member").
export { stepOf };
export type { StateTile, StateTileMapProps };

const COLS = 12;
const ROWS = 8;
const GAP = 4;
const MIN_TILE = 44;
const MAX_TILE = 70;

const shade = (step: number) => {
  const [bg, fg] = STEP_RAMP[step];
  return { bg: ramps.blue[bg], fg: fg === 'white' ? ramps.white : ramps.blue[fg] };
};

export function StateTileMap({ tiles, legend = ['Fewer', 'More'], 'aria-label': ariaLabel, style }: StateTileMapProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const nav = useNavigator();
  const [width, setWidth] = useState(0);
  const sorted = tiles
    .map((x) => x.value)
    .filter((v): v is number => v != null)
    .sort((a, b) => a - b);
  const size = Math.min(MAX_TILE, Math.max(MIN_TILE, Math.floor((width - GAP * (COLS - 1)) / COLS)));
  const gridW = size * COLS + GAP * (COLS - 1);
  const gridH = size * ROWS + GAP * (ROWS - 1);
  return (
    <View style={[{ gap: 12 }, style]}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView horizontal scrollEnabled={gridW > width} showsHorizontalScrollIndicator={gridW > width}>
            <View accessibilityLabel={ariaLabel} accessibilityRole="list" style={{ width: gridW, height: gridH }}>
              {tiles.map((tile) => {
                const { bg, fg } = tile.value == null ? { bg: t.colors.surface2, fg: t.colors.muted } : shade(stepOf(tile.value, sorted));
                const shown = tile.value == null ? '—' : (tile.text ?? tile.value.toLocaleString('en-US'));
                const box: ViewStyle = {
                  position: 'absolute',
                  left: (tile.col - 1) * (size + GAP),
                  top: (tile.row - 1) * (size + GAP),
                  width: size,
                  height: size,
                  borderRadius: t.radii.tag,
                  backgroundColor: bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: tile.current ? 2 : 0,
                  borderColor: t.colors.text,
                };
                const name = `${tile.code} ${tile.value == null ? '' : shown}. ${tile.label}`;
                const body = (
                  <>
                    <Text token="small" weight={700} style={{ color: fg, lineHeight: 16 }} maxFontSizeMultiplier={maxScale.chart}>
                      {tile.code}
                    </Text>
                    <Text token="caption" weight={400} num style={{ color: fg }} maxFontSizeMultiplier={maxScale.chart}>
                      {shown}
                    </Text>
                  </>
                );
                return tile.href ? (
                  <Pressable
                    key={tile.code}
                    accessibilityRole="link"
                    accessibilityLabel={name}
                    accessibilityState={{ selected: !!tile.current }}
                    onPress={() => nav.push(tile.href!)}
                    style={({ pressed }) => [box, pressed && { borderWidth: 2, borderColor: t.colors.text }]}
                  >
                    {body}
                  </Pressable>
                ) : (
                  <View key={tile.code} accessible accessibilityLabel={name} style={box}>
                    {body}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {inText(legend[0], { token: 'small', tone: 'muted' })}
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {STEP_RAMP.map(([bg]) => (
            <View key={bg} style={{ width: 24, height: 10, backgroundColor: ramps.blue[bg] }} />
          ))}
        </View>
        {inText(legend[1], { token: 'small', tone: 'muted' })}
      </View>
    </View>
  );
}
