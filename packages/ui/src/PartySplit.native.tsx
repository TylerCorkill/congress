import { View, type StyleProp, type ViewStyle } from 'react-native';
import { PARTY_NAME, type PartyKey } from '@congress/core/format';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';
import { partySplit, type PartySplitProps } from './PartySplit.types';

// Native PartySplit (PartySplit.tsx). The bar is hidden from screen readers; each row
// reads as one element, "Republicans: 284".
export type { PartySplitProps };

const TONE = { D: 'dem', R: 'rep', I: 'ind' } as const satisfies Record<PartyKey, string>;

export function PartySplit({ counts, style }: PartySplitProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const { bar, rows } = partySplit(counts);
  return (
    <View style={[{ gap: 12 }, style]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', height: 20, gap: 3 }}>
        {bar.length ? (
          bar.map((p) => <View key={p.party} testID={`split-${p.party}`} style={{ flexGrow: p.count, flexShrink: 1, flexBasis: 0, minWidth: 2, backgroundColor: t.colors[TONE[p.party]] }} />)
        ) : (
          <View testID="split-none" style={{ flex: 1, backgroundColor: t.colors.border }} />
        )}
      </View>
      {rows.length > 0 && (
        <View accessibilityRole="list">
          {rows.map((p) => (
            <View
              key={p.party}
              accessible
              accessibilityLabel={`${PARTY_NAME[p.party]}: ${p.count.toLocaleString('en-US')}`}
              style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 }}
            >
              <Text token="small" weight={700} tone={TONE[p.party]}>
                {PARTY_NAME[p.party]}
              </Text>
              <Text token="figureSm" family="serif" num maxFontSizeMultiplier={maxScale.chart}>
                {p.count.toLocaleString('en-US')}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
