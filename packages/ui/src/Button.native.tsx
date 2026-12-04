import { useState } from 'react';
import { Linking, Pressable, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { buttonClass } from './classes';
import type { ButtonCommonProps, ButtonVariant, LinkButtonCommonProps, ToggleButtonCommonProps, ToggleButtonVariant } from './Button.types';
import { label } from './native/label';
import { useFocusRing } from './native/Text';
import { maxScale, MIN_TOUCH, slopFor, useTheme, type Theme } from './native/theme';

// Native Button, LinkButton and ToggleButton: Pressable with the web variants' colours
// (Button.tsx / classes.ts), a 44pt minimum touch target, pressed and disabled states,
// and the matching accessibility role and state.
export type { ButtonVariant, ToggleButtonVariant };
export { buttonClass };

type NativeExtras = {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** A long press (Tooltip sets it to show its hint). */
  onLongPress?: () => void;
  accessibilityHint?: string;
};
export type ButtonProps = ButtonCommonProps & NativeExtras;
export type LinkButtonProps = LinkButtonCommonProps & NativeExtras;
export type ToggleButtonProps = ToggleButtonCommonProps & NativeExtras;

type Look = { box: ViewStyle; pressed: ViewStyle; text: TextStyle; pressedText?: TextStyle; slop?: ReturnType<typeof slopFor> };

const QUIET_HEIGHT = 32;

export function buttonLook(t: Theme, variant: ButtonVariant): Look {
  const text = t.text('control', { weight: 500 });
  const box: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: t.radii.control,
    borderWidth: 1,
  };
  const sized: ViewStyle = { minHeight: MIN_TOUCH, paddingHorizontal: t.spacing.controlX, paddingVertical: t.spacing.controlY };
  switch (variant) {
    case 'primary':
      return {
        box: { ...box, ...sized, borderColor: t.colors.accent, backgroundColor: t.colors.accent },
        pressed: { opacity: 0.85 },
        text: { ...text, color: t.colors.onAccent },
      };
    case 'quiet':
      return {
        box: { ...box, minHeight: QUIET_HEIGHT, paddingHorizontal: 8, paddingVertical: 4, borderColor: 'transparent', backgroundColor: 'transparent' },
        pressed: { backgroundColor: t.colors.surface2 },
        text: { ...text, color: t.colors.muted },
        pressedText: { color: t.colors.accent },
        slop: slopFor(QUIET_HEIGHT),
      };
    default:
      return {
        box: { ...box, ...sized, borderColor: t.colors.borderStrong, backgroundColor: t.colors.surface },
        pressed: { backgroundColor: t.colors.surface2 },
        text: { ...text, color: t.colors.text },
      };
  }
}

function useLook(variant: ButtonVariant) {
  return buttonLook(useTheme(), variant);
}

export function Button({ variant = 'secondary', isDisabled, onPress, onLongPress, children, style, testID, accessibilityHint, 'aria-label': ariaLabel }: ButtonProps) {
  const look = useLook(variant);
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ariaLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={look.slop}
      testID={testID}
      {...focus.handlers}
      style={({ pressed }) => [look.box, pressed && look.pressed, isDisabled && { opacity: 0.5 }, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, pressed && look.pressedText], maxScale.control)}
    </Pressable>
  );
}

const EXTERNAL = /^[a-z][a-z0-9+.-]*:/i;

/**
 * A link styled as a button. An app path goes through the app's Navigator (push, with
 * routerOptions); a URL with a scheme (https:, mailto:) opens outside the app.
 */
export function LinkButton({ variant = 'secondary', href, routerOptions, isDisabled, children, style, testID, onLongPress, accessibilityHint, 'aria-label': ariaLabel }: LinkButtonProps) {
  const look = useLook(variant);
  const nav = useNavigator();
  const focus = useFocusRing();
  const disabled = isDisabled || !href;
  const external = !!href && EXTERNAL.test(href);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={ariaLabel}
      accessibilityHint={accessibilityHint ?? (external ? 'Opens outside the app' : undefined)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        /* v8 ignore next -- a LinkButton without an href is disabled, so Pressable never calls onPress */
        if (!href) return;
        if (external) void Linking.openURL(href);
        else nav.push(href, routerOptions);
      }}
      onLongPress={onLongPress}
      hitSlop={look.slop}
      testID={testID}
      {...focus.handlers}
      style={({ pressed }) => [look.box, pressed && look.pressed, disabled && { opacity: 0.5 }, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, pressed && look.pressedText], maxScale.control)}
    </Pressable>
  );
}

/** An on/off button: secondary when off and accent-soft when on (button), or a borderless icon. */
export function ToggleButton({ variant = 'button', isSelected, defaultSelected = false, onChange, isDisabled, children, style, testID, onLongPress, accessibilityHint, 'aria-label': ariaLabel }: ToggleButtonProps) {
  const t = useTheme();
  const focus = useFocusRing();
  const [own, setOwn] = useState(defaultSelected);
  const on = isSelected ?? own;
  const look = buttonLook(t, variant === 'icon' ? 'quiet' : 'secondary');
  const onBox: ViewStyle = variant === 'icon' ? {} : { borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft };
  const onText: TextStyle = variant === 'icon' ? { color: t.colors.accent } : { ...t.text('control', { weight: 600 }), color: t.colors.accent };
  const iconBox: ViewStyle | null = variant === 'icon' ? { minWidth: QUIET_HEIGHT } : null;
  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={ariaLabel}
      accessibilityState={{ checked: on, disabled: !!isDisabled }}
      accessibilityHint={accessibilityHint}
      onLongPress={onLongPress}
      disabled={isDisabled}
      onPress={() => {
        setOwn(!on);
        onChange?.(!on);
      }}
      hitSlop={look.slop}
      testID={testID}
      {...focus.handlers}
      style={({ pressed }) => [look.box, iconBox, on && onBox, pressed && look.pressed, isDisabled && { opacity: 0.5 }, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, on && onText, pressed && look.pressedText], maxScale.control)}
    </Pressable>
  );
}
