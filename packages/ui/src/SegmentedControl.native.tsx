import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import type { SegmentedControlProps } from './SegmentedControl.types';
import { label, textOf } from './native/label';
import { useFocusRing } from './native/Text';
import { maxScale, MIN_TOUCH, useTheme } from './native/theme';

export type { SegmentedControlProps };

function Segment({ text, selected, first, onPress }: { text: SegmentedControlProps<string>['options'][number][1]; selected: boolean; first: boolean; onPress: () => void }) {
  const t = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={textOf(text) || undefined}
      onPress={onPress}
      {...focus.handlers}
      style={[
        {
          minHeight: MIN_TOUCH,
          flexShrink: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderLeftWidth: first ? 0 : 1,
          borderLeftColor: t.colors.borderStrong,
          borderBottomWidth: 3,
          borderBottomColor: selected ? t.colors.accent : 'transparent',
          backgroundColor: t.colors.surface,
        },
        focus.ring && { ...focus.ring, outlineOffset: -3 },
      ]}
    >
      {({ pressed }) =>
        label(text, [t.text('control', { weight: selected ? 700 : 400 }), { color: t.colors.text }, pressed && { textDecorationLine: 'underline' }], maxScale.control)
      }
    </Pressable>
  );
}

/** One choice out of a few, side by side: a radio group (one option always selected). */
export function SegmentedControl<K extends string>({ options, value, onChange, 'aria-label': ariaLabel, style }: SegmentedControlProps<K> & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={ariaLabel}
      style={[{ flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden', borderWidth: 1, borderColor: t.colors.borderStrong }, style]}
    >
      {options.map(([k, text], i) => (
        <Segment key={k} text={text} selected={k === value} first={i === 0} onPress={() => k !== value && onChange(k)} />
      ))}
    </View>
  );
}
