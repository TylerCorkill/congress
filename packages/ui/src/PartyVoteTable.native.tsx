import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './native/Text';
import { maxScale, useLargeText, useTheme } from './native/theme';
import { partyVoteRows, type PartyVote, type PartyVoteTableProps } from './PartyVoteTable.types';
import { voteCount } from './VoteTotals.types';

// Native PartyVoteTable (PartyVoteTable.tsx). Each row reads as one sentence, so the
// column heads are hidden from screen readers. With large text (or `stacked`) the columns don't
// fit, so each party is a block of labeled counts.
export { partyVoteRows };
export type { PartyVote, PartyVoteTableProps };

const TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;
const HEAD: Record<string, 'yes' | 'no'> = { Yes: 'yes', No: 'no' };

export function PartyVoteTable({ parties, style, stacked }: PartyVoteTableProps & { style?: StyleProp<ViewStyle>; stacked?: boolean }) {
  const t = useTheme();
  const large = useLargeText();
  const { columns, rows } = partyVoteRows(parties);
  // The party column takes 2 shares to a count's 1; "Present" gets a bit more to fit its word.
  const flex = (c: string) => (c === 'Present' ? 1.25 : 1);
  const line = { borderBottomWidth: 1, borderBottomColor: t.colors.border };
  const row = { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 12 } as const;
  const text = { token: 'small', maxFontSizeMultiplier: maxScale.chart } as const;
  if (stacked ?? large)
    return (
      <View accessibilityLabel="Votes by party" style={style}>
        {rows.map((r) => (
          <View key={r.name} accessible accessibilityLabel={r.label} style={[{ paddingVertical: 12, gap: 4 }, r.party && line]}>
            <Text {...text} weight={700} tone={r.party && TONE[r.party]}>
              {r.name}
            </Text>
            {r.counts.map((n, i) => (
              <View key={columns[i]} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 }}>
                <Text {...text} tone={HEAD[columns[i]]}>
                  {columns[i]}
                </Text>
                <Text {...text} weight={r.party ? 400 : 700} num>
                  {voteCount(n)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  return (
    <View accessibilityLabel="Votes by party" style={style}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[row, line]}>
        <Text {...text} weight={700} style={{ flex: 2 }}>
          Party
        </Text>
        {columns.map((c) => (
          <Text key={c} {...text} weight={700} tone={HEAD[c]} style={{ flex: flex(c), textAlign: 'right' }}>
            {c === 'Not voting' ? 'Not\nvoting' : c}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.name} accessible accessibilityLabel={r.label} style={[row, r.party && line]}>
          <Text {...text} weight={700} tone={r.party && TONE[r.party]} style={{ flex: 2 }}>
            {r.name}
          </Text>
          {r.counts.map((n, i) => (
            <Text key={columns[i]} {...text} weight={r.party ? 400 : 700} num style={{ flex: flex(columns[i]), textAlign: 'right' }}>
              {voteCount(n)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
