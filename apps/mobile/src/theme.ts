import { useColorScheme, useWindowDimensions, type TextStyle } from 'react-native';
import { breakpoints, colors, radii, shadows, spacing, type, type ColorScheme, type Palette, type TypeToken } from '@congress/ui/tokens';

// The app theme: the design tokens (@congress/ui/tokens, generated from tokens.css) for
// the system colour scheme, plus the font faces loaded in src/fonts.ts. Components in
// @congress/ui (#27) build on the same tokens; this is the app shell's slice of them.

export type FontFamily = 'sans' | 'serif';
export type FontWeight = 400 | 500 | 600 | 700;

// One registered face per weight (React Native can't pick a weight out of a family on
// Android), named as @expo-google-fonts exports them. src/fonts.ts loads exactly these.
export const FACES: Record<FontFamily, Record<FontWeight, string>> = {
  sans: { 400: 'PublicSans_400Regular', 500: 'PublicSans_500Medium', 600: 'PublicSans_600SemiBold', 700: 'PublicSans_700Bold' },
  serif: { 400: 'SourceSerif4_400Regular', 500: 'SourceSerif4_500Medium', 600: 'SourceSerif4_600SemiBold', 700: 'SourceSerif4_700Bold' },
};

/** The font face for a family and weight (fontFamily only: never set fontWeight with it). */
export const face = (family: FontFamily = 'sans', weight: FontWeight = 400): TextStyle => ({ fontFamily: FACES[family][weight] });

export type Theme = {
  scheme: ColorScheme;
  colors: Palette;
  /** At or above breakpoints.md (48rem): the tablet layout and the wide type steps. */
  wide: boolean;
  /** A text-* token as a React Native text style, in the token's weight unless given one. */
  text: (token: TypeToken, opts?: { family?: FontFamily; weight?: FontWeight }) => TextStyle;
  radii: typeof radii;
  spacing: typeof spacing;
  cardShadow: (typeof shadows.card)[ColorScheme];
};

export function makeTheme(scheme: ColorScheme, wide: boolean): Theme {
  const scale = type[wide ? 'wide' : 'phone'];
  return {
    scheme,
    colors: colors[scheme],
    wide,
    text: (token, opts = {}) => {
      const t: { fontSize: number; lineHeight: number; fontWeight?: number; letterSpacing?: number } = scale[token];
      const weight = (opts.weight ?? t.fontWeight ?? 400) as FontWeight;
      return { fontSize: t.fontSize, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing, ...face(opts.family, weight) };
    },
    radii,
    spacing,
    cardShadow: shadows.card[scheme],
  };
}

// Made once, so a theme is a stable object (safe in memo and effect deps).
const THEMES: Record<ColorScheme, [phone: Theme, wide: Theme]> = {
  light: [makeTheme('light', false), makeTheme('light', true)],
  dark: [makeTheme('dark', false), makeTheme('dark', true)],
};

/** The theme for the system colour scheme (light when the system doesn't say) and width. */
export function useTheme(): Theme {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const wide = useWindowDimensions().width >= breakpoints.md;
  return THEMES[scheme][wide ? 1 : 0];
}
