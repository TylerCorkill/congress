import { useEffect } from 'react';
import { AccessibilityInfo, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { cardClass } from './classes';
import { hasBody, hasValue, type CardProps, type ErrorBoxProps, type FactProps, type FactsProps, type NoticeProps, type NoticeTone, type SectionProps } from './Card.types';
import { textOf } from './native/label';
import { boxChildren, inText, Text } from './native/Text';
import { useTheme } from './native/theme';

// Native Card, Section, Facts/Fact, Notice and ErrorBox (Card.tsx): the same surfaces,
// borders, radii and insets from the tokens. Strings inside them are wrapped in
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

/** A message in an outlined box, with no status colour; an urgent one is announced as an alert. */
export function Notice({ tone, urgent = tone === 'danger', title, action, children, style }: NoticeProps & Styled) {
  const t = useTheme();
  // accessibilityLiveRegion is Android only; VoiceOver is told directly.
  const announcement = urgent ? [textOf(title), textOf(children)].filter(Boolean).join(', ') : '';
  useEffect(() => {
    if (announcement && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);
  return (
    <View
      accessibilityRole={urgent ? 'alert' : 'summary'}
      accessibilityLiveRegion={urgent ? 'assertive' : 'polite'}
      style={[{ alignItems: 'flex-start', gap: 8, borderWidth: 1, borderColor: t.colors.borderStrong, backgroundColor: t.colors.surface, paddingHorizontal: 20, paddingVertical: 16 }, style]}
    >
      {title ? <Text weight={700}>{title}</Text> : null}
      {/* 646: the web's 38em reading width at the 17px body size */}
      {hasBody(children) ? <View style={{ maxWidth: 646 }}>{inText(children)}</View> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

/** A failed load, in place of the content: an urgent Notice. */
export function ErrorBox({ title, action, children, style }: ErrorBoxProps & Styled) {
  return (
    <Notice urgent title={title} action={action} style={[{ margin: 16 }, style]}>
      {children}
    </Notice>
  );
}
