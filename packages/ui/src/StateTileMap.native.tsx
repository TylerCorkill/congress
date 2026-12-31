import { useState } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle, useWindowDimensions } from 'react-native';
import { STATE_STEPS, stateScale, tileText } from '@congress/core/charts/fingerprint';
import { useNavigator } from '@congress/core/nav';
import { Text, useFocusRing } from './native/Text';
import { maxScale, useTheme, type Theme } from './native/theme';
import type { StateTile, StateTileMapProps } from './StateTileMap.types';

// Native StateTileMap (StateTileMap.tsx): the same 12 × 8 tile grid and legend. Tiles fill
// the width down to MIN_TILE, then the grid keeps that size and scrolls sideways. A tile
// with href is a link through the app's Navigator. With numbers={false} the tiles show only
// their codes and always fit the width, however small. Each tile reads as its code, the
// number and the label ("OR 41. Oregon: 12 bills per member").
export type { StateTile, StateTileMapProps };

const COLS = 12;
const ROWS = 8;
const GAP = 4;
const MIN_TILE = 44;
const MAX_TILE = 70;
const CHOSEN = 3;
// a code or number too wide for its tile shrinks instead of reaching the edges
const FIT = { numberOfLines: 1, adjustsFontSizeToFit: true } as const;

// 0 and no data (step -1): the page's own colour, outside the scale.
const tone = (t: Theme, step: number) => {
  if (step < 0) return { bg: t.colors.bg, fg: t.colors.muted };
  const [bg, fg] = STATE_STEPS[step];
  return { bg: t.color(bg), fg: t.color(fg) };
};

export function StateTileMap({ tiles, unit, numbers = true, routerOptions, 'aria-label': ariaLabel, style }: StateTileMapProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const nav = useNavigator();
  const [width, setWidth] = useState(0);
  // tiles and the legend's swatches grow with their text, up to the chart text's cap
  const scale = Math.min(maxScale.chart, Math.max(1, useWindowDimensions().fontScale));
  const swatch = 14 * scale;
  const { stepOf, legend } = stateScale(tiles);
  const fit = Math.floor((width - GAP * (COLS - 1)) / COLS);
  const size = Math.min(MAX_TILE, numbers ? Math.max(Math.round(MIN_TILE * scale), fit) : fit);
  const gridW = size * COLS + GAP * (COLS - 1);
  const gridH = size * ROWS + GAP * (ROWS - 1);
  return (
    <View style={[{ gap: 12 }, style]}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView horizontal scrollEnabled={gridW > width} showsHorizontalScrollIndicator={gridW > width}>
            <View accessibilityLabel={ariaLabel} accessibilityRole="list" style={{ width: gridW, height: gridH }}>
              {tiles.map((tile) => (
                <Tile
                  key={tile.code}
                  tile={tile}
                  size={size}
                  numbers={numbers}
                  {...tone(t, tile.value == null ? -1 : stepOf(tile.value))}
                  onPress={tile.href ? () => nav.push(tile.href!, routerOptions) : undefined}
                />
              ))}
            </View>
          </ScrollView>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 8 }}>
        {legend.map(({ step, label }) => (
          <View key={step} accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: swatch, height: swatch, borderWidth: 1, borderColor: t.colors.mark, backgroundColor: tone(t, step).bg }} />
            <Text token="caption" num>
              {label}
            </Text>
          </View>
        ))}
        {unit ? (
          <Text token="caption" tone="muted">
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Tile({ tile, size, numbers, bg, fg, onPress }: { tile: StateTile; size: number; numbers: boolean; bg: string; fg: string; onPress?: () => void }) {
  const t = useTheme();
  const focus = useFocusRing();
  const shown = tileText(tile);
  const box: ViewStyle = {
    position: 'absolute',
    left: (tile.col - 1) * (size + GAP),
    top: (tile.row - 1) * (size + GAP),
    width: size,
    height: size,
    backgroundColor: bg,
    alignItems: 'center',
    justifyContent: 'center',
    // room between a tile's number and its edges, at any text size
    paddingHorizontal: numbers ? 4 : 1,
    // The chosen state: a ring inside the tile, in its text colour.
    borderWidth: tile.current ? CHOSEN : 1,
    borderColor: tile.current ? fg : t.colors.mark,
  };
  const name = `${tile.code} ${tile.value == null ? '' : shown}. ${tile.label}`;
  const body = (
    <>
      <Text token="chart" weight={700} style={{ color: fg, lineHeight: 16 }} maxFontSizeMultiplier={maxScale.chart} {...FIT}>
        {tile.code}
      </Text>
      {numbers ? (
        <Text token="chart" weight={400} num style={{ color: fg }} maxFontSizeMultiplier={maxScale.chart} {...FIT}>
          {shown}
        </Text>
      ) : null}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      accessibilityState={{ selected: !!tile.current }}
      onPress={onPress}
      {...focus.handlers}
      style={({ pressed }) => [box, pressed && !tile.current && { borderWidth: 2, borderColor: fg }, focus.ring]}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={name} style={box}>
      {body}
    </View>
  );
}
