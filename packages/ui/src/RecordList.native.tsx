import { Children, isValidElement, useContext, type ReactNode } from 'react';
import { Linking, Pressable, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { COLUMNS, LOADING_DETAILS, PHRASE_COLUMNS, type ListRecord, type RecordListProps, type RecordRowProps, type StatusLayout } from './RecordList.types';
import { hasContent } from './RecordPage.types';
import { BesideFrames } from './native/frameCell';
import { inText, Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useLargeText, useTheme } from './native/theme';

// Native RecordList and RecordRow (RecordList.tsx): the same columns at 700 and 1100,
// stacked under 700 and with large text. A title link is at least 44pt tall.
export type { ListRecord, RecordListProps, RecordRowProps, StatusLayout };

/** Whether it can flow inside one paragraph (so a comma can join it to the date). */
const isText = (node: ReactNode) => Children.toArray(node).every((c) => !isValidElement(c) || c.type === Text || c.type === RNText);

export function RecordRow({
  number,
  title,
  href,
  meta,
  status,
  date,
  testID,
  loading,
  statusLayout = 'phrase',
  stacked,
  style,
}: RecordRowProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const nav = useNavigator();
  const focus = useFocusRing();
  const large = useLargeText();
  const beside = useContext(BesideFrames);
  const step = stacked || large ? 'phone' : t.step;
  const columns = step === 'phone' ? null : COLUMNS[step === 'desktop' && beside ? 'beside' : step];
  const sentence = statusLayout === 'sentence';
  const hasStatus = hasContent(status);
  const phrase = !sentence && hasStatus;
  const split = phrase && step === 'desktop' && !beside;
  // The room that makes a one-line title 44pt; the other columns start as far down.
  const pad = Math.max(0, Math.ceil((MIN_TOUCH - (t.text('item').lineHeight as number)) / 2));
  const heading = (pressed: boolean) => (
    <Text token="item" family="serif" style={pressed && { textDecorationLine: 'underline' }}>
      {title}
    </Text>
  );
  const dateText = date ? (
    <Text tone="muted" style={columns && (sentence || split) && { textAlign: 'right' }}>
      {date}
    </Text>
  ) : null;

  const third = () => {
    if (!phrase) return dateText;
    // A phone's one line: "Passed House, Dec 11".
    if (!columns && date && isText(status)) return inText([status, ', ', date]);
    if (split)
      return (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: COLUMNS.gap }}>
          <View style={{ width: PHRASE_COLUMNS[0] }}>{inText(status)}</View>
          <View style={{ width: PHRASE_COLUMNS[1] }}>{dateText}</View>
        </View>
      );
    return (
      <>
        {inText(status)}
        {dateText}
      </>
    );
  };

  return (
    <View
      role="listitem"
      style={[{ flexDirection: columns ? 'row' : 'column', columnGap: COLUMNS.gap, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border }, style]}
    >
      <View style={columns && { width: columns[0], paddingTop: pad }}>
        <Text tone="muted">{number}</Text>
      </View>
      <View style={columns && { flex: 1, minWidth: 0 }}>
        {href ? (
          <Pressable
            testID={testID}
            accessibilityRole="link"
            // a scheme (https:) is outside the app
            onPress={() => (/^[a-z][a-z0-9+.-]*:/i.test(href) ? void Linking.openURL(href) : nav.push(href))}
            {...focus.handlers}
            style={[{ alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: pad }, focus.ring]}
          >
            {({ pressed }) => heading(pressed)}
          </Pressable>
        ) : (
          <View testID={testID} style={{ paddingVertical: pad }}>
            {heading(false)}
          </View>
        )}
        {loading ? <Text tone="muted">{LOADING_DETAILS}</Text> : hasContent(meta) && <View>{inText(meta, { tone: 'muted' })}</View>}
        {sentence && hasStatus && <View style={{ marginTop: 3 }}>{inText(status)}</View>}
      </View>
      {(phrase || date) && <View style={columns ? { width: columns[1], paddingTop: pad } : { marginTop: 4 }}>{third()}</View>}
    </View>
  );
}

export function RecordList({ records, statusLayout, stacked, style }: RecordListProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  if (!records.length) return null;
  return (
    <View role="list" style={[{ borderBottomWidth: 1, borderBottomColor: t.colors.border }, style]}>
      {records.map(({ key, ...record }) => (
        <RecordRow key={key} {...record} statusLayout={statusLayout} stacked={stacked} />
      ))}
    </View>
  );
}
