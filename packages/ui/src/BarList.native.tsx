import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { barPct, barValue, type BarItem, type BarListProps } from './BarList.types';
import { openHref } from './RecordList.native';
import { Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useLargeText, useTheme } from './native/theme';

// Native BarList (BarList.tsx). A row reads as one: "Health, 7". With large text the count
// goes under its label.
export type { BarItem, BarListProps };

type RowProps = { item: BarItem; pct: number; chosen: boolean; onSelect?: BarListProps['onSelect'] };

function Row({ item, pct, chosen, onSelect }: RowProps) {
  const t = useTheme();
  const large = useLargeText();
  const nav = useNavigator();
  const focus = useFocusRing();
  const name = [item.label, barValue(item.value), item.note].filter(Boolean).join(', ');
  const choose = item.disabled ? undefined : onSelect;
  // every row of a list to choose from keeps a 3px edge, so all bars start at one line
  const edge = onSelect && { borderLeftWidth: 3, borderLeftColor: chosen ? t.colors.accent : 'transparent', paddingLeft: 6 };
  const weight = chosen ? 700 : 400;
  const body = (pressed: boolean) => (
    <>
      <View style={{ flexDirection: large ? 'column' : 'row', justifyContent: 'space-between', columnGap: 16 }}>
        <Text weight={weight} style={[{ flexShrink: 1 }, pressed && { textDecorationLine: 'underline' }]}>
          {item.label}
        </Text>
        <Text weight={weight} num>
          {barValue(item.value)}
        </Text>
      </View>
      {pct > 0 && <View testID="bar" style={{ marginTop: 4, height: 10, minWidth: 2, width: `${pct}%`, backgroundColor: t.colors.mark }} />}
      {item.note ? (
        <Text token="small" tone="muted" style={{ marginTop: 4 }}>
          {item.note}
        </Text>
      ) : null}
    </>
  );
  if (!choose && !item.href)
    return (
      <View role="listitem" accessible accessibilityLabel={name} style={edge}>
        {body(false)}
      </View>
    );
  return (
    <View role="listitem">
      <Pressable
        accessibilityRole={choose ? 'togglebutton' : 'link'}
        accessibilityState={choose ? { checked: chosen } : undefined}
        accessibilityLabel={name}
        onPress={() => (choose ? choose(chosen ? null : item.id) : openHref(item.href!, nav.push))}
        {...focus.handlers}
        style={[
          { minHeight: MIN_TOUCH, justifyContent: 'center' },
          edge,
          focus.ring,
        ]}
      >
        {({ pressed }) => body(pressed)}
      </Pressable>
    </View>
  );
}

// a list to choose from hangs the edge and its gap in the margin, so labels start at the heading
const HANG = { marginLeft: -9 };

export function BarList({ label, items, selected, onSelect, style }: BarListProps & { style?: StyleProp<ViewStyle> }) {
  if (!items.length) return null;
  return (
    <View role="list" accessibilityLabel={label} style={[{ gap: 16 }, onSelect && HANG, style]}>
      {items.map((item) => (
        <Row key={item.id} item={item} pct={barPct(item.value, items)} chosen={selected === item.id} onSelect={onSelect} />
      ))}
    </View>
  );
}
