import { Children, isValidElement, useContext, type ReactNode } from 'react';
import { Linking, Pressable, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { COLUMNS, LOADING_DETAILS, PHRASE_COLUMNS, VOTE_COLUMNS, type ListRecord, type RecordListProps, type RecordRowProps, type StatusLayout } from './RecordList.types';
import { hasContent } from './RecordPage.types';
import { BesideFrames } from './native/frameCell';
import { StackRows } from './native/stackRows';
import { inText, keepTags, Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useLargeText, useTheme } from './native/theme';

// Native RecordList and RecordRow (RecordList.tsx): the same columns at 700 and 1100,
// stacked under 700 and with large text. A title link is at least 44pt tall.
export type { ListRecord, RecordListProps, RecordRowProps, StatusLayout };

/** Whether it can flow inside one paragraph (so a comma can join it to the date). */
const isText = (node: ReactNode) => Children.toArray(node).every((c) => !isValidElement(c) || c.type === Text || c.type === RNText);

/** The columns of a row (RecordList's, or VoteList's `table`); null stacked, on a phone and with large text. */
export function useRowColumns(stacked: boolean | undefined, table: typeof COLUMNS | typeof VOTE_COLUMNS = COLUMNS) {
  const t = useTheme();
  const large = useLargeText();
  const asked = useContext(StackRows);
  const beside = useContext(BesideFrames) && t.step === 'desktop';
  const step = stacked || large || asked ? 'phone' : t.step;
  const columns: readonly [number, number] | null = step === 'phone' ? null : table[beside ? 'beside' : step];
  // The room that makes a one-line title 44pt; the other columns start as far down.
  const pad = Math.max(0, Math.ceil((MIN_TOUCH - (t.text('item').lineHeight as number)) / 2));
  return { columns, pad, step, beside };
}

/** A row's title: a link at least 44pt tall when it has an href, else text. */
export function RowTitle({ title, href, testID, label }: { title: string; href?: string; testID?: string; label?: string }) {
  const nav = useNavigator();
  const focus = useFocusRing();
  const { pad } = useRowColumns(false);
  const heading = (pressed: boolean) => (
    <Text token="item" family="serif" style={pressed && { textDecorationLine: 'underline' }}>
      {title}
    </Text>
  );
  if (!href)
    return (
      <View testID={testID} style={{ paddingVertical: pad }}>
        {heading(false)}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => openHref(href, nav.push)}
      {...focus.handlers}
      style={[{ alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: pad }, focus.ring]}
    >
      {({ pressed }) => heading(pressed)}
    </Pressable>
  );
}

/** A scheme (https:) is outside the app. */
export const openHref = (href: string, push: (href: string) => void) => (/^[a-z][a-z0-9+.-]*:/i.test(href) ? void Linking.openURL(href) : push(href));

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
  const { columns, pad, step, beside } = useRowColumns(stacked);
  const sentence = statusLayout === 'sentence';
  const hasStatus = hasContent(status);
  const phrase = !sentence && hasStatus;
  const split = phrase && step === 'desktop' && !beside;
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
        <RowTitle title={title} href={href} testID={testID} />
        {loading ? <Text tone="muted">{LOADING_DETAILS}</Text> : hasContent(meta) && <View>{inText(keepTags(meta), { tone: 'muted' })}</View>}
        {/* a Text stays its own paragraph: nested in another, its numberOfLines would do nothing */}
        {sentence && hasStatus && <View style={{ marginTop: 3 }}>{isValidElement(status) && status.type === Text ? status : inText(status)}</View>}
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
