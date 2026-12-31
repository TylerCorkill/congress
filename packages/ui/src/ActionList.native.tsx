import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { ActionListProps, ListAction } from './ActionList.types';
import { COLUMNS } from './RecordList.types';
import { useRowColumns } from './RecordList.native';
import { hasContent } from './RecordPage.types';
import { inText, Text } from './native/Text';
import { useTheme } from './native/theme';

// Native ActionList (ActionList.tsx): the same columns at 700 and 1100, stacked under 700
// and with large text.
export type { ActionListProps, ListAction };

export function ActionList({ actions, style }: ActionListProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const { columns } = useRowColumns(false);
  if (!actions.length) return null;
  return (
    <View role="list" style={style}>
      {actions.map(({ date, text, official, chamber, meta }, i) => (
        <View
          key={i}
          role="listitem"
          style={{ flexDirection: columns ? 'row' : 'column', columnGap: COLUMNS.gap, rowGap: 4, paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border }}
        >
          <View style={columns && { width: columns[0] }}>
            <Text tone="muted">{date}</Text>
          </View>
          <View style={[{ gap: 4 }, columns && { flex: 1, minWidth: 0 }]}>
            <View>{inText(text, { token: 'reading', family: 'serif' })}</View>
            {official ? (
              <Text token="small" tone="muted">
                {official}
              </Text>
            ) : null}
            {(chamber || hasContent(meta)) && <View>{inText([chamber, chamber && hasContent(meta) ? ', ' : null, meta], { token: 'small', tone: 'muted' })}</View>}
          </View>
        </View>
      ))}
    </View>
  );
}
