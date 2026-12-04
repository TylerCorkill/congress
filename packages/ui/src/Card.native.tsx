import { View, type StyleProp, type ViewStyle } from 'react-native';
import { cardClass } from './classes';
import { hasBody, hasValue, type CardProps, type ErrorBoxProps, type FactProps, type FactsProps, type NoticeProps, type NoticeTone, type SectionProps } from './Card.types';
import { boxChildren, inText, Text } from './native/Text';
import { useTheme } from './native/theme';
import type { ColorToken } from './tokens.generated';

// Native Card, Section, Facts/Fact, Notice and ErrorBox (Card.tsx): the same surfaces,
// borders, radii, insets and tones from the tokens. Strings inside them are wrapped in
// a Text of the right style, so <Notice>Demo key</Notice> works as on the web.
export { cardClass };
export type { CardProps, ErrorBoxProps, FactProps, FactsProps, NoticeProps, NoticeTone, SectionProps };
type Styled = { style?: StyleProp<ViewStyle> };

/** A surface panel; `padded` adds the standard inset. */
export function Card({ padded = false, children, style }: CardProps & Styled) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: 1, borderRadius: t.radii.card },
        t.shadow.card,
        padded && { paddingHorizontal: 18, paddingVertical: 16 },
        style,
      ]}
    >
      {boxChildren(children)}
    </View>
  );
}

/** A titled card section (h2 + optional aside). Renders nothing when it has no body. */
export function Section({ title, aside, children, style }: SectionProps & Styled) {
  if (!hasBody(children)) return null;
  return (
    <Card padded style={style}>
      <View style={{ marginBottom: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <Text token="title" family="serif" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {title}
        </Text>
        <View style={{ flex: 1 }} />
        {aside}
      </View>
      {children}
    </Card>
  );
}

/** One "name value" pair in a Facts row; nothing without a value (0 counts). */
export function Fact({ name, children }: FactProps) {
  if (!hasValue(children)) return null;
  return (
    <Text tone="muted">
      {name}{' '}
      <Text weight={600} tone="text">
        {children}
      </Text>
    </Text>
  );
}

export function Facts({ children, style }: FactsProps & Styled) {
  return <View style={[{ marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6 }, style]}>{children}</View>;
}

const NOTICE: Record<NoticeTone, [bg: ColorToken, fg: ColorToken]> = {
  info: ['accentSoft', 'accent'],
  warning: ['warningSoft', 'warning'],
  danger: ['dangerSoft', 'danger'],
  success: ['successSoft', 'success'],
};

/** A status line in a box (danger is announced as an alert). */
export function Notice({ tone = 'info', children, style }: NoticeProps & Styled) {
  const t = useTheme();
  const [bg, fg] = NOTICE[tone];
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : 'summary'}
      accessibilityLiveRegion={tone === 'danger' ? 'assertive' : 'polite'}
      style={[{ borderRadius: t.radii.control, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: t.colors[bg] }, style]}
    >
      {inText(children, { tone: fg })}
    </View>
  );
}

/** A failed load, in place of the content. */
export function ErrorBox({ children, style }: ErrorBoxProps & Styled) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[{ paddingHorizontal: 16, paddingVertical: 40 }, style]}>
      <Text tone="danger" style={{ textAlign: 'center' }}>
        <Text tone="danger" hidden>
          ⚠{' '}
        </Text>
        {children}
      </Text>
    </View>
  );
}
