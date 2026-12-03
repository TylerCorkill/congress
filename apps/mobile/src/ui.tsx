import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import type { TypeToken } from '@congress/ui/tokens';
import { useTheme, type FontFamily, type FontWeight } from './theme';

// The app shell's few drawing primitives, on the tokens. The component library's native
// implementations (#27) replace these as they land.

type TxtProps = {
  token?: TypeToken;
  family?: FontFamily;
  weight?: FontWeight;
  tone?: 'text' | 'muted' | 'accent' | 'danger' | 'onAccent';
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
  accessibilityRole?: 'header' | 'text';
};

/** Text in a type token (text-body by default) and a semantic colour. */
export function Txt({ token = 'body', family, weight, tone = 'text', numberOfLines, style, children, accessibilityRole }: TxtProps) {
  const t = useTheme();
  return (
    <Text numberOfLines={numberOfLines} accessibilityRole={accessibilityRole} style={[t.text(token, { family, weight }), { color: t.colors[tone] }, style]}>
      {children}
    </Text>
  );
}

/** A screen's background (--bg). */
export function Screen({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ flex: 1, backgroundColor: t.colors.bg }, style]}>{children}</View>;
}

/** A bordered surface (Card). */
export function Card({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: t.radii.card, padding: t.spacing.card },
        t.cardShadow ? { boxShadow: t.cardShadow.boxShadow } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A notice strip (Notice): info on accent-soft, warning, or danger. */
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger'; children?: ReactNode }) {
  const t = useTheme();
  const [bg, fg] =
    tone === 'danger' ? [t.colors.dangerSoft, t.colors.danger] : tone === 'warning' ? [t.colors.warningSoft, t.colors.warning] : [t.colors.accentSoft, t.colors.accent];
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: bg, borderRadius: t.radii.control, paddingHorizontal: t.spacing.unit * 3, paddingVertical: t.spacing.unit * 2 }}>
      <Text style={[t.text('small'), { color: fg }]}>{children}</Text>
    </View>
  );
}

/** A plain button (secondary, or primary on the accent). */
export function Btn({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: t.spacing.controlX,
        borderRadius: t.radii.control,
        borderWidth: 1,
        borderColor: primary ? t.colors.accent : t.colors.borderStrong,
        backgroundColor: primary ? t.colors.accent : t.colors.surface,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[t.text('control', { weight: 500 }), { color: primary ? t.colors.onAccent : t.colors.text, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}
