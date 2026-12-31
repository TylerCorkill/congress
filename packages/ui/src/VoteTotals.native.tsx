import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';
import { voteCount, voteShares, type VoteTotalsProps } from './VoteTotals.types';

// Native VoteTotals (VoteTotals.tsx). It reads as one element: "376 yes, 43 no".
export { voteShares };
export type { VoteTotalsProps };

export function VoteTotals({ yes, no, compact, style }: VoteTotalsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const [y, n] = voteShares(yes, no);
  const side = (count: number, word: string, tone: 'yes' | 'no') =>
    compact ? (
      // the list-row form grows with the system size like the text around it
      <Text tone={tone} weight={700} num>
        {`${voteCount(count)} ${word.toLowerCase()}`}
      </Text>
    ) : (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        {/* iOS clips the top of the digits at the web's line height of 1, so the line is taller here. */}
        <Text token="voteTotal" family="serif" tone={tone} num maxFontSizeMultiplier={maxScale.chart} style={{ lineHeight: Math.round(t.text('voteTotal').fontSize! * 1.2) }}>
          {voteCount(count)}
        </Text>
        <Text token="item" weight={700} tone={tone} maxFontSizeMultiplier={maxScale.chart}>
          {word}
        </Text>
      </View>
    );
  const part = (share: number, color: string) => <View style={{ flexGrow: share, flexBasis: 0, minWidth: 2, backgroundColor: color }} />;
  return (
    <View accessible accessibilityLabel={`${voteCount(yes)} yes, ${voteCount(no)} no`} style={[{ gap: compact ? 4 : 12 }, style]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 16 }}>
        {side(yes, 'Yes', 'yes')}
        {side(no, 'No', 'no')}
      </View>
      <View style={{ flexDirection: 'row', gap: 3, height: compact ? 10 : 20 }}>
        {y > 0 && part(y, t.colors.yes)}
        {n > 0 && part(n, t.colors.no)}
        {y + n === 0 && part(1, t.colors.scale2)}
      </View>
    </View>
  );
}
