import { useContext, useEffect } from 'react';
import { AccessibilityInfo, Platform, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { COLUMNS } from './RecordList.types';
import { titleWidth, type LoadingRowsProps } from './LoadingRows.types';
import { BesideFrames } from './native/frameCell';
import { StackRows } from './native/stackRows';
import { Text } from './native/Text';
import { useLargeText, useTheme } from './native/theme';

// Native LoadingRows (LoadingRows.tsx): one column on a phone, the record list's three
// columns from tablet width. The bars are hidden from screen readers.
export type { LoadingRowsProps };

export function LoadingRows({ rows = 4, label, style }: LoadingRowsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const large = useLargeText();
  const asked = useContext(StackRows);
  const beside = useContext(BesideFrames);
  // RecordRow's columns: one on a phone and with large text.
  const columns = t.step === 'phone' || large || asked ? null : COLUMNS[t.step === 'desktop' && beside ? 'beside' : t.step];
  const bar = (width: DimensionValue, height = 16) => <View style={{ width, height, backgroundColor: t.colors.border }} />;
  // accessibilityLiveRegion is Android only; VoiceOver is told directly.
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(label);
  }, [label]);
  return (
    <View style={style}>
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          testID="loading-row"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: columns ? 'row' : 'column', columnGap: COLUMNS.gap, rowGap: 4, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border }}
        >
          <View style={{ width: columns?.[0] }}>{bar(56)}</View>
          <View style={{ flex: columns ? 1 : undefined, gap: 12 }}>
            {bar(`${titleWidth(i)}%`)}
            {bar(`${titleWidth(i) / 2}%`, 12)}
          </View>
          <View style={{ width: columns?.[1] }}>{bar(72)}</View>
        </View>
      ))}
      <View accessible accessibilityLiveRegion="polite" style={{ marginTop: rows > 0 ? 16 : 0 }}>
        <Text tone="muted">{label}</Text>
      </View>
    </View>
  );
}
