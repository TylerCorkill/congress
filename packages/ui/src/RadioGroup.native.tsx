import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import type { RadioGroupProps } from './RadioGroup.types';
import { textOf } from './native/label';
import { Text, useFocusRing } from './native/Text';
import { maxScale, useTheme } from './native/theme';

// Native RadioGroup (RadioGroup.tsx): a radiogroup of radios, 48pt tall, that wrap.
export type { RadioGroupProps };

function Option({ text, selected, onPress }: { text: RadioGroupProps<string>['options'][number][1]; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={textOf(text) || undefined}
      onPress={onPress}
      {...focus.handlers}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, maxWidth: '100%' }}
    >
      {({ pressed }) => (
        <>
          <View
            style={[
              {
                width: 18,
                height: 18,
                flexShrink: 0,
                borderRadius: 9,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? t.colors.accent : t.colors.borderStrong,
                backgroundColor: pressed ? t.colors.surface2 : t.colors.surface,
              },
              focus.ring,
            ]}
          >
            {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.colors.accent }} />}
          </View>
          <Text style={{ flexShrink: 1 }} maxFontSizeMultiplier={maxScale.control}>
            {text}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** A labelled row of radio buttons that narrows a list; choosing one applies at once. */
export function RadioGroup<K extends string>({ label, options, value, onChange, style }: RadioGroupProps<K> & { style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ maxWidth: '100%' }, style]}>
      <Text token="bodyStrong" maxFontSizeMultiplier={maxScale.control}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 }}>
        {options.map(([k, text]) => (
          <Option key={k} text={text} selected={k === value} onPress={() => k !== value && onChange(k)} />
        ))}
      </View>
    </View>
  );
}
