import { Platform, useWindowDimensions } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

/**
 * An icon that stays at `size`. On Android, expo-symbols draws it as a glyph in a box of that
 * size, and the system font size enlarges the glyph but not the box, which cuts it off.
 */
export function Icon({ size, ...props }: Omit<SymbolViewProps, 'size' | 'style'> & { size: number }) {
  const { fontScale } = useWindowDimensions();
  return <SymbolView {...props} size={Platform.OS === 'android' ? size / fontScale : size} style={{ width: size, height: size }} />;
}
