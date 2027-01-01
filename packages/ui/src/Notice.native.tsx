import { useEffect } from 'react';
import { AccessibilityInfo, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { hasBody, type ErrorBoxProps, type NoticeProps, type NoticeTone } from './Notice.types';
import { textOf } from './native/label';
import { inText, Text } from './native/Text';
import { useTheme } from './native/theme';

// Native Notice and ErrorBox (Notice.tsx): the same box from the tokens. Strings inside are
// wrapped in a Text of the right style, so <Notice>Demo key</Notice> works as on the web.
export type { ErrorBoxProps, NoticeProps, NoticeTone };
type Styled = { style?: StyleProp<ViewStyle> };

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
