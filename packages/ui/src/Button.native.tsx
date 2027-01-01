import { useState, type ComponentRef, type Ref } from 'react';
import { Linking, Pressable, type StyleProp, type TextStyle, type View, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { buttonClass } from './classes';
import type { ButtonCommonProps, ButtonVariant, LinkButtonCommonProps, ToggleButtonCommonProps, ToggleButtonVariant } from './Button.types';
import { label } from './native/label';
import { useFocusRing } from './native/Text';
import { face, maxScale, MIN_TOUCH, slopFor, useTheme, type Theme } from './native/theme';

// Native Button, LinkButton and ToggleButton: Pressable with the web variants' colours
// (Button.tsx / classes.ts), square, at least 44pt, pressed and disabled states,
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
/** `ref` reaches the button's view, to move screen reader focus to it. */
export type ButtonProps = ButtonCommonProps & NativeExtras & { ref?: Ref<ComponentRef<typeof View>> };
export type LinkButtonProps = LinkButtonCommonProps & NativeExtras;
export type ToggleButtonProps = ToggleButtonCommonProps & NativeExtras;

type Look = { box: ViewStyle; pressed: ViewStyle; text: TextStyle; pressedText?: TextStyle; slop?: ReturnType<typeof slopFor> };

const UNDERLINED: TextStyle = { textDecorationLine: 'underline' };
// A label too long for its button wraps, as it does on the web: at large text on a narrow
// phone "Open on congress.gov" was cut off. It needs to shrink, the button being a row.
const WRAPPED: TextStyle = { flexShrink: 1, textAlign: 'center' };
const WRAP = 0;

export function buttonLook(t: Theme, variant: ButtonVariant): Look {
  const text = { ...t.text('bodyStrong'), ...WRAPPED };
  const box: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 0,
    borderWidth: 1,
    minHeight: MIN_TOUCH,
  };
  // 'solid' is said outright: Android keeps the disabled dashes when the style is only taken away.
  const sized: ViewStyle = { paddingHorizontal: t.spacing.unit * 6, paddingVertical: t.spacing.unit * 3, borderStyle: 'solid' };
  switch (variant) {
    case 'primary':
      return {
        box: { ...box, ...sized, borderColor: t.colors.button, backgroundColor: t.colors.button },
        pressed: { borderColor: t.colors.buttonHover, backgroundColor: t.colors.buttonHover },
        text: { ...text, color: t.colors.onButton },
      };
    case 'quiet':
      return {
        box: { ...box, minWidth: MIN_TOUCH, paddingHorizontal: 8, paddingVertical: 4, borderColor: 'transparent', backgroundColor: 'transparent' },
        pressed: {},
        text: { ...text, ...UNDERLINED, color: t.colors.accent },
        // Already underlined, and React Native has no underline thickness: the colour changes.
        pressedText: { color: t.colors.text },
        slop: slopFor(MIN_TOUCH),
      };
    default:
      return {
        box: { ...box, ...sized, borderColor: t.colors.borderStrong, backgroundColor: t.colors.surface },
        pressed: {},
        text: { ...text, color: t.colors.text },
        pressedText: UNDERLINED,
      };
  }
}

/** What disabling changes: a dashed outline and muted text with no fill (quiet: muted text only). */
function disabledLook(t: Theme, variant: ButtonVariant): { box: ViewStyle | null; text: TextStyle } {
  const text: TextStyle = { color: t.colors.muted };
  if (variant === 'quiet') return { box: null, text: { ...text, textDecorationLine: 'none' } };
  return { box: { borderStyle: 'dashed', borderColor: t.colors.borderStrong, backgroundColor: 'transparent' }, text };
}

function useLook(variant: ButtonVariant) {
  const t = useTheme();
  return { look: buttonLook(t, variant), off: disabledLook(t, variant) };
}

export function Button({ variant = 'secondary', isDisabled, onPress, onLongPress, children, style, testID, accessibilityHint, ref, 'aria-label': ariaLabel, 'aria-expanded': expanded }: ButtonProps) {
  const { look, off } = useLook(variant);
  const focus = useFocusRing();
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={ariaLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, ...(expanded === undefined ? {} : { expanded }) }}
      disabled={isDisabled}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={look.slop}
      testID={testID}
      {...focus.handlers}
      style={({ pressed }) => [look.box, pressed && look.pressed, isDisabled && off.box, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, pressed && look.pressedText, isDisabled && off.text], maxScale.control, WRAP)}
    </Pressable>
  );
}

const EXTERNAL = /^[a-z][a-z0-9+.-]*:/i;

/**
 * A link styled as a button. An app path goes through the app's Navigator (push, with
 * routerOptions); a URL with a scheme (https:, mailto:) opens outside the app.
 */
export function LinkButton({ variant = 'secondary', href, routerOptions, isDisabled, children, style, testID, onLongPress, accessibilityHint, 'aria-label': ariaLabel }: LinkButtonProps) {
  const { look, off } = useLook(variant);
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
      style={({ pressed }) => [look.box, pressed && look.pressed, disabled && off.box, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, pressed && look.pressedText, disabled && off.text], maxScale.control, WRAP)}
    </Pressable>
  );
}

/** An on/off button, bold with an accent bar along the bottom when on: secondary shape (button) or the quiet look (icon). */
export function ToggleButton({ variant = 'button', isSelected, defaultSelected = false, onChange, isDisabled, children, style, testID, onLongPress, accessibilityHint, 'aria-label': ariaLabel }: ToggleButtonProps) {
  const t = useTheme();
  const focus = useFocusRing();
  const [own, setOwn] = useState(defaultSelected);
  const on = isSelected ?? own;
  const { look, off } = useLook(variant === 'icon' ? 'quiet' : 'secondary');
  const bar = on && !isDisabled;
  // The 1px outline plus a 3px bar; the bottom padding gives up the 3px, so the height holds.
  const onBox: ViewStyle =
    variant === 'icon'
      ? { borderBottomWidth: 4, borderBottomColor: t.colors.accent, paddingBottom: 1 }
      : { borderColor: t.colors.accent, borderBottomWidth: 4, paddingBottom: t.spacing.unit * 3 - 3 };
  const weight = face('sans', on ? 700 : 400);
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
      style={({ pressed }) => [look.box, bar && onBox, pressed && look.pressed, isDisabled && off.box, focus.ring, style]}
    >
      {({ pressed }) => label(children, [look.text, weight, pressed && look.pressedText, isDisabled && off.text], maxScale.control, WRAP)}
    </Pressable>
  );
}
