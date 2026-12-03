import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { EmptyProps, StackProps } from './layout.types';
import { inText } from './native/Text';

// Native Spacer, Stack and Empty (layout.tsx).
export type { EmptyProps, StackProps };
type Styled = { style?: StyleProp<ViewStyle> };

/** Takes the free space in a row. */
export const Spacer = () => <View style={{ flex: 1 }} />;

/** A column with the 16px gap. */
export const Stack = ({ children, style }: StackProps & Styled) => <View style={[{ gap: 16 }, style]}>{children}</View>;

/** "Nothing here" in place of a list. */
export function Empty({ children, style }: EmptyProps & Styled) {
  return (
    <View style={[{ paddingHorizontal: 16, paddingVertical: 40 }, style]}>
      {inText(children, { tone: 'muted', style: { textAlign: 'center' } })}
    </View>
  );
}
