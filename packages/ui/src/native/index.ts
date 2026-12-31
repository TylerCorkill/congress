// @congress/ui/native: what native screens draw with besides the components (import
// those from @congress/ui, which resolves to the *.native.tsx files under Metro).
//
//   const t = useTheme();                       // colours, type, radii, spacing for the scheme
//   <Text token="small" tone="muted" num>…</Text>
//   <View style={{ backgroundColor: t.colors.surface, borderRadius: t.radii.card }} />
//
// React Native only: never import it from web code.
export { FACES, face, LARGE_TEXT, makeTheme, maxScale, MIN_TOUCH, num, resolveColor, slopFor, useLargeText, useTheme } from './theme';
export type { FontFamily, FontWeight, Theme } from './theme';
export { boxChildren, inText, keepTags, Screen, Text, useFocusRing } from './Text';
export type { TextProps } from './Text';
export { StackRows } from './stackRows';
export { fieldBox, fieldLabel, fieldPlaceholder, fieldText, focusedField } from './field';
export { buttonLook } from '../Button.native';
