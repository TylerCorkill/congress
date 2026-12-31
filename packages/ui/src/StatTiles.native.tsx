import { Pressable, View, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { countText } from './CountList.types';
import type { StatTile, StatTilesProps } from './StatTiles.types';
import { Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useLargeText, useTheme } from './native/theme';

export type { StatTile, StatTilesProps };

const GAP = 28;

/**
 * The large counts a page opens with (StatTiles.tsx). Four across from 700 points and two on a
 * phone; with large system text, two and one. A tile with href or onPress is pressed as a
 * whole and has an underlined label. Each reads as "label: count".
 */
export function StatTiles({ items, routerOptions }: StatTilesProps) {
  const t = useTheme();
  const large = useLargeText();
  const nav = useNavigator();
  if (!items.length) return null;
  const across = (t.step === 'phone' ? 2 : 4) / (large ? 2 : 1);
  // half the gap on each side of a column, so the columns are exact shares of the width
  const column: ViewStyle = { width: `${100 / across}%`, paddingHorizontal: GAP / 2 };
  return (
    <View accessibilityRole="list" style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 24, marginHorizontal: -GAP / 2 }}>
      {items.map((item) => (
        <View key={item.label} style={column}>
          <Tile item={item} onPress={item.onPress ?? (item.href ? () => nav.push(item.href!, routerOptions) : undefined)} />
        </View>
      ))}
    </View>
  );
}

function Tile({ item: { label, value, href }, onPress }: { item: StatTile; onPress?: () => void }) {
  const t = useTheme();
  const focus = useFocusRing();
  const box: ViewStyle = { flexGrow: 1, minHeight: MIN_TOUCH, borderTopWidth: 1, borderTopColor: t.colors.borderStrong, paddingTop: 12 };
  const name = `${label}: ${countText(value)}`;
  const body = (
    <>
      <Text token="figure" family="serif" num>
        {countText(value)}
      </Text>
      <Text tone={onPress ? 'accent' : 'muted'} style={onPress ? { textDecorationLine: 'underline' } : undefined}>
        {label}
      </Text>
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={name}
      onPress={onPress}
      {...focus.handlers}
      style={({ pressed }) => [box, { opacity: pressed ? 0.5 : 1 }, focus.ring]}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={name} style={box}>
      {body}
    </View>
  );
}
