import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { EmptyProps } from './layout.types';
import { inText } from './native/Text';

// Native Empty (layout.tsx).
export type { EmptyProps };
type Styled = { style?: StyleProp<ViewStyle> };

/** "Nothing here" in place of a list. */
export function Empty({ children, style }: EmptyProps & Styled) {
  return (
    <View style={[{ paddingHorizontal: 16, paddingVertical: 40 }, style]}>
      {inText(children, { tone: 'muted', style: { textAlign: 'center' } })}
    </View>
  );
}
