import { View } from 'react-native';
import { countText, type Count, type CountListProps } from './CountList.types';
import { Text } from './native/Text';
import { useTheme } from './native/theme';

export type { Count, CountListProps };

/** Labels with serif numbers, a line over each, for a Frame (CountList.tsx). */
export function CountList({ counts }: CountListProps) {
  const t = useTheme();
  if (!counts.length) return null;
  return (
    <View>
      {counts.map(({ label, value }) => (
        // One stop for a screen reader: the label, then its number. It wraps with large text.
        <View
          key={label}
          accessible
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 16, paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.colors.border }}
        >
          <Text style={{ flexShrink: 1 }}>{label}</Text>
          <Text token="figureSm" family="serif" num style={{ marginLeft: 'auto' }}>
            {countText(value)}
          </Text>
        </View>
      ))}
    </View>
  );
}
