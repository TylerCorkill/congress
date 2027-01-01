import { memo } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { COLUMNS, VOTE_COLUMNS } from './RecordList.types';
import { openHref, RowTitle, useRowColumns } from './RecordList.native';
import { hasTotals, LOADING_VOTE, NO_TOTALS, TOTALS_LOADING, voteSentence, type ListVote, type VoteListProps, type VoteListRowProps } from './VoteList.types';
import { VoteTotals } from './VoteTotals.native';
import { Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useTheme } from './native/theme';

// Native VoteList and VoteListRow (VoteList.tsx). The title link reads the whole row, so
// what it says is hidden from screen readers where it is drawn; the measure is its own link.
export type { ListVote, VoteListProps, VoteListRowProps };

const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

function Measure({ text, href }: { text: string; href: string }) {
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openHref(href, nav.push)}
      {...focus.handlers}
      style={({ pressed }) => [{ minHeight: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }, focus.ring]}
    >
      <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );
}

export const VoteListRow = memo(function VoteListRow({ style, ...props }: VoteListRowProps & { style?: StyleProp<ViewStyle> }) {
  const { number, date, title, href, question, measure, measureHref, yes, no, totalsPending, noTotalsReason, result, loading, testID, stacked } = props;
  const t = useTheme();
  const { columns, pad } = useRowColumns(stacked, VOTE_COLUMNS);
  const hide = href ? HIDDEN : null;
  const bar = (width: `${number}%`, height: number) => <View style={{ width, height, backgroundColor: t.colors.border }} />;
  const line = measureHref ? question && `${question},` : [question, measure].filter(Boolean).join(', ');
  return (
    <View
      role="listitem"
      accessible={loading || undefined}
      accessibilityLabel={loading ? [number, date, LOADING_VOTE.toLowerCase()].filter(Boolean).join(', ') : undefined}
      testID={loading ? testID : undefined}
      style={[{ flexDirection: columns ? 'row' : 'column', columnGap: COLUMNS.gap, rowGap: 4, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border }, style]}
    >
      <View {...hide} style={columns && { width: columns[0], paddingTop: pad }}>
        {columns ? (
          <>
            <Text tone="muted">{number}</Text>
            {date ? <Text tone="muted">{date}</Text> : null}
          </>
        ) : (
          <Text tone="muted">{[number, date].filter(Boolean).join(', ')}</Text>
        )}
      </View>
      <View style={columns && { flex: 1, minWidth: 0 }}>
        {loading ? (
          <View style={{ gap: 12, paddingTop: pad }}>
            {bar('75%', 16)}
            {bar('40%', 12)}
            <Text tone="muted">{LOADING_VOTE}</Text>
          </View>
        ) : (
          <>
            {/* a row that isn't loading has a title */}
            <RowTitle title={title!} href={href} testID={testID} label={voteSentence(props)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4 }}>
              {line ? (
                <View {...hide} style={{ flexShrink: 1 }}>
                  <Text tone="muted">{line}</Text>
                </View>
              ) : null}
              {measureHref && measure ? <Measure text={measure} href={measureHref} /> : null}
            </View>
          </>
        )}
      </View>
      <View {...hide} style={[{ gap: 6 }, columns ? { width: columns[1], paddingTop: pad } : { marginTop: 4 }]}>
        {loading ? (
          bar('100%', 10)
        ) : (
          <>
            {hasTotals(yes, no) ? (
              <VoteTotals yes={yes!} no={no!} compact />
            ) : totalsPending ? (
              // as tall as the counts and bar that will take its place
              <View accessible={!href || undefined} accessibilityLabel={TOTALS_LOADING} style={{ paddingTop: (t.text('body').lineHeight as number) + 4 }}>
                {bar('100%', 10)}
              </View>
            ) : (
              <View>
                <Text tone="muted">{NO_TOTALS}</Text>
                {noTotalsReason ? (
                  <Text token="small" tone="muted">
                    {noTotalsReason}
                  </Text>
                ) : null}
              </View>
            )}
            {result ? <Text>{result}</Text> : null}
          </>
        )}
      </View>
    </View>
  );
});

export function VoteList({ votes, stacked, style }: VoteListProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  if (!votes.length) return null;
  return (
    <View role="list" style={[{ borderBottomWidth: 1, borderBottomColor: t.colors.border }, style]}>
      {votes.map(({ key, ...vote }) => (
        <VoteListRow key={key} {...vote} stacked={stacked} />
      ))}
    </View>
  );
}
