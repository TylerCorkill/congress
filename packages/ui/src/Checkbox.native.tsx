import { useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import type { CheckboxCommonProps, SwitchCommonProps } from './Checkbox.types';
import { Check } from './icons';
import { label, textOf } from './native/label';
import { useFocusRing } from './native/Text';
import { MIN_TOUCH, useTheme } from './native/theme';

// Native Checkbox and Switch with the web's look (Checkbox.tsx): an 18px box / a 36×20
// track beside the label, the whole row pressable (44pt tall), role checkbox / switch.
type NativeExtras = { style?: StyleProp<ViewStyle>; testID?: string };
export type CheckboxProps = CheckboxCommonProps & NativeExtras;
export type SwitchProps = SwitchCommonProps & NativeExtras;

function useToggle(isSelected: boolean | undefined, defaultSelected: boolean | undefined, onChange?: (v: boolean) => void): [boolean, () => void] {
  const [own, setOwn] = useState(defaultSelected ?? false);
  const on = isSelected ?? own;
  return [
    on,
    () => {
      setOwn(!on);
      onChange?.(!on);
    },
  ];
}

function Row({
  role,
  checked,
  isDisabled,
  onPress,
  ariaLabel,
  children,
  control,
  style,
  testID,
}: {
  role: 'checkbox' | 'switch';
  checked: boolean | 'mixed';
  isDisabled?: boolean;
  onPress: () => void;
  ariaLabel?: string;
  children?: ReactNode;
  control: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const t = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={ariaLabel ?? (textOf(children) || undefined)}
      accessibilityState={{ checked, disabled: !!isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      {...focus.handlers}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: MIN_TOUCH, alignSelf: 'flex-start' }, pressed && { opacity: 0.7 }, isDisabled && { opacity: 0.5 }, style]}
    >
      <View style={focus.ring && { ...focus.ring, outlineOffset: 2, borderRadius: 4 }}>{control}</View>
      {label(children, [t.text('body'), { color: t.colors.text, flexShrink: 1 }])}
    </Pressable>
  );
}

/** A checkbox with its label. */
export function Checkbox({ isSelected, defaultSelected, onChange, isIndeterminate, isDisabled, children, 'aria-label': ariaLabel, style, testID }: CheckboxProps) {
  const t = useTheme();
  const [on, toggle] = useToggle(isSelected, defaultSelected, onChange);
  const filled = on || isIndeterminate;
  return (
    <Row
      role="checkbox"
      checked={isIndeterminate ? 'mixed' : on}
      isDisabled={isDisabled}
      onPress={toggle}
      ariaLabel={ariaLabel}
      style={style}
      testID={testID}
      control={
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: t.radii.tag,
            borderWidth: 2,
            borderColor: filled ? t.colors.accent : t.colors.borderStrong,
            backgroundColor: filled ? t.colors.accent : t.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isIndeterminate ? <View style={{ width: 8, height: 2, backgroundColor: t.colors.onAccent }} /> : on ? <Check color={t.colors.onAccent} size={14} strokeWidth={2.5} /> : null}
        </View>
      }
    >
      {children}
    </Row>
  );
}

/** An on/off setting that applies at once (e.g. "Show supporter counts"). */
export function Switch({ isSelected, defaultSelected, onChange, isDisabled, children, 'aria-label': ariaLabel, style, testID }: SwitchProps) {
  const t = useTheme();
  const [on, toggle] = useToggle(isSelected, defaultSelected, onChange);
  return (
    <Row
      role="switch"
      checked={on}
      isDisabled={isDisabled}
      onPress={toggle}
      ariaLabel={ariaLabel}
      style={style}
      testID={testID}
      control={
        <View
          style={{
            width: 36,
            height: 20,
            borderRadius: 999,
            borderWidth: 2,
            borderColor: on ? t.colors.accent : t.colors.borderStrong,
            backgroundColor: on ? t.colors.accent : t.colors.surface2,
            paddingHorizontal: 2,
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 12, height: 12, borderRadius: 999, backgroundColor: on ? t.colors.onAccent : t.colors.muted, transform: [{ translateX: on ? 16 : 0 }] }} />
        </View>
      }
    >
      {children}
    </Row>
  );
}
