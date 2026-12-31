import { Children, isValidElement, useContext, useState, type ReactNode } from 'react';
import { Text as RNText, View, type AccessibilityRole, type StyleProp, type TextProps as RNTextProps, type TextStyle, type ViewStyle } from 'react-native';
import type { ColorToken, TypeToken } from '../tokens.generated';
import { FocusRingColor } from './ringColor';
import { num as numStyle, textCap, useTheme, type FontFamily, type FontWeight } from './theme';

// Native-only drawing primitives for screens: the counterparts of the web's
// `text-body text-muted font-semibold num` class strings and the page background.

export type TextProps = {
  /** The type token (text-body by default). */
  token?: TypeToken;
  /** sans (Karla) or serif (Libre Caslon Text: h1/h2, names and titles). */
  family?: FontFamily;
  /** Overrides the token's weight. */
  weight?: FontWeight;
  /** A semantic colour token (text, muted, accent, danger, onAccent, dem, ...). */
  tone?: ColorToken;
  /** Tabular lining figures (the web's `num`). */
  num?: boolean;
  /** Upper case with caps tracking (the web's `uppercase` on text-label). */
  caps?: boolean;
  numberOfLines?: number;
  selectable?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  /** Hide from screen readers (decorative text). */
  hidden?: boolean;
  /** Dynamic Type cap; by default text stops at 48pt on a phone, 96pt from a tablet up (textCap). */
  maxFontSizeMultiplier?: number;
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
} & Pick<RNTextProps, 'onPress' | 'ellipsizeMode' | 'testID'>;

/** Text in a type token and a semantic colour: `<Text token="small" tone="muted">`. */
export function Text({ token = 'body', family, weight, tone = 'text', num, caps, hidden, maxFontSizeMultiplier, style, children, ...rest }: TextProps) {
  const t = useTheme();
  const type = t.text(token, { family, weight });
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? textCap(type.fontSize!, t.step)}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : undefined}
      style={[type, { color: t.colors[tone] }, num && numStyle, caps && { textTransform: 'uppercase' }, style]}
    >
      {children}
    </RNText>
  );
}

/** A screen's background (--bg), filling its parent. */
export function Screen({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ flex: 1, backgroundColor: t.colors.bg }, style]}>{children}</View>;
}

/** Keyboard focus for a Pressable (hardware keyboards, iPad): spread `handlers`, draw `ring`. */
export function useFocusRing(): { focused: boolean; handlers: { onFocus: () => void; onBlur: () => void }; ring: ViewStyle | null } {
  const t = useTheme();
  const color = useContext(FocusRingColor);
  const [focused, setFocused] = useState(false);
  const ring = color ? { ...t.focusRing, outlineColor: color } : t.focusRing;
  return { focused, handlers: { onFocus: () => setFocused(true), onBlur: () => setFocused(false) }, ring: focused ? ring : null };
}

/**
 * Children as text: strings, numbers and Text elements flow as one paragraph (nested
 * Text, so <Notice>Saved <Text weight={600}>3</Text> bills</Notice> works); anything else
 * (a View, a Button) stands on its own, with the strings around it wrapped.
 */
export function inText(children: ReactNode, props: Omit<TextProps, 'children'> = {}): ReactNode {
  const parts = Children.toArray(children);
  if (parts.every((c) => !isValidElement(c) || c.type === Text || c.type === RNText)) return <Text {...props}>{children}</Text>;
  return parts.map((c, i) =>
    isValidElement(c) ? (
      c
    ) : (
      <Text key={`t${i}`} {...props}>
        {c}
      </Text>
    ),
  );
}

/** Children of a container (Card, Stack): left as they are unless some are bare strings, which inText() wraps. */
export function boxChildren(children: ReactNode, props: Omit<TextProps, 'children'> = {}): ReactNode {
  const parts = Children.toArray(children);
  return parts.some((c) => typeof c === 'string' || typeof c === 'number') ? inText(children, props) : children;
}
