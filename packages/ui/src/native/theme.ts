import { useColorScheme, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';
import { breakpoints, colors, radii, ramps, shadows, spacing, type, type ColorScheme, type Palette, type TypeToken } from '../tokens.generated';

// The native theme: the design tokens (@congress/ui/tokens, generated from tokens.css) for
// the system colour scheme and the window width, plus the font faces. Every native
// component in this package draws with it, and so should screens (@congress/ui/native).
//
// Why not class names on native: see "Styling" in CLAUDE.md (Uniwind was tried and
// rejected: it folds tokens.css's light and dark blocks into one, and Tailwind's font
// weights can't pick a font face).

export type FontFamily = 'sans' | 'serif';
export type FontWeight = 400 | 500 | 600 | 700;

// One registered face per file (React Native can't pick a weight out of a family on
// Android), named as @expo-google-fonts exports them. The app loads exactly these
// (apps/mobile/src/fonts.ts). Karla comes in 400 and 700, so 500 shows as 400 and 600 as
// 700, as a browser does. Libre Caslon Text is used at 400 only, upright or italic.
export const FACES: Record<FontFamily, Record<FontWeight, string>> = {
  sans: { 400: 'Karla_400Regular', 500: 'Karla_400Regular', 600: 'Karla_700Bold', 700: 'Karla_700Bold' },
  serif: { 400: 'LibreCaslonText_400Regular', 500: 'LibreCaslonText_400Regular', 600: 'LibreCaslonText_400Regular', 700: 'LibreCaslonText_400Regular' },
};
const SERIF_ITALIC = 'LibreCaslonText_400Regular_Italic';

/**
 * The font face for a family and weight (fontFamily only: never set fontWeight with it).
 * `italic` only changes the serif; sans stays upright, since no Karla italic is loaded.
 */
export const face = (family: FontFamily = 'sans', weight: FontWeight = 400, italic = false): TextStyle => ({
  fontFamily: italic && family === 'serif' ? SERIF_ITALIC : FACES[family][weight],
});

/** Tabular lining figures: the web's `num` utility. */
export const num: TextStyle = { fontVariant: ['tabular-nums', 'lining-nums'] };

/**
 * Dynamic Type caps (maxFontSizeMultiplier). Body text scales freely; controls, tags and
 * chart text stop where their fixed-height layout would break.
 */
export const maxScale = { control: 1.6, tag: 1.4, chart: 1.3 } as const;

/**
 * The system font scale from which layouts give up side-by-side arrangements: one column, frames
 * stacked, tables as labeled blocks. Above iOS's largest ordinary size (about 1.35) and under its
 * first accessibility size (about 1.8); Android's sizes go up to 2.
 */
export const LARGE_TEXT = 1.5;

/** Whether the system text is large enough (LARGE_TEXT) to lay out for. */
export const useLargeText = () => useWindowDimensions().fontScale >= LARGE_TEXT;

/**
 * The largest that system text scaling may draw any text, in points: on a phone a long word in a
 * title ("Appropriations") still fits a line instead of breaking apart. Body text still grows
 * to almost three times its size.
 */
const LARGEST = { phone: 48, tablet: 96, desktop: 96 } as const;

/** The Dynamic Type cap that keeps text of `fontSize` within LARGEST (never below its own size). */
export const textCap = (fontSize: number, step: keyof typeof LARGEST) => Math.max(1, LARGEST[step] / fontSize);

/** The smallest touch target (Apple HIG and Material: 44pt / 48dp; 44 here). */
export const MIN_TOUCH = 44;

/** hitSlop that grows a box of the given height to MIN_TOUCH. */
export const slopFor = (height: number) => {
  const v = Math.max(0, Math.ceil((MIN_TOUCH - height) / 2));
  return { top: v, bottom: v, left: v, right: v };
};

export type Theme = {
  scheme: ColorScheme;
  colors: Palette;
  /** At or above breakpoints.md (48rem): the tablet layout. */
  wide: boolean;
  /** The type scale's step: tablet from breakpoints.tablet (700), desktop from breakpoints.desktop (1100). */
  step: keyof typeof type;
  /** A text-* token as a React Native text style, in the token's weight unless given one. */
  text: (token: TypeToken, opts?: { family?: FontFamily; weight?: FontWeight; italic?: boolean }) => TextStyle;
  radii: typeof radii;
  spacing: typeof spacing;
  /** shadow-card as a style (nothing in dark mode). */
  cardShadow: (typeof shadows.card)[ColorScheme];
  /** shadow-card / shadow-pop as React Native styles. */
  shadow: { card: ViewStyle; pop: ViewStyle };
  /** The keyboard focus ring (focusRing on the web): 3px accent outline, 3px out (set outlineOffset: -3 where a container clips it). */
  focusRing: ViewStyle;
  /** A CSS colour as the web components take it ('var(--c-D)', '#fff') in this scheme. */
  color: (css: string) => string;
};

const VAR = /^var\(\s*--([a-z0-9-]+)\s*(?:,[^)]*)?\)$/i;
const camel = (s: string) => s.replace(/-([a-z0-9])/gi, (_, c: string) => c.toUpperCase());
const UTILITY_ALIASES: Record<string, string> = { border: 'border', text: 'text', line: 'border', 'line-strong': 'borderStrong', ink: 'text' };

/** Resolve a CSS colour: var(--token) / var(--color-blue-600) to hex; anything else as is. */
export function resolveColor(css: string, palette: Palette): string {
  const m = VAR.exec(css.trim());
  if (!m) return css;
  const name = m[1];
  const ramp = /^color-([a-z]+)-(\d+)$/.exec(name);
  if (ramp) {
    const r = (ramps as Record<string, unknown>)[ramp[1]];
    if (r && typeof r === 'object') return (r as Record<string, string>)[ramp[2]] ?? css;
  }
  if (name === 'color-white') return ramps.white;
  const key = camel(UTILITY_ALIASES[name.replace(/^color-/, '')] ?? name.replace(/^color-/, ''));
  return (palette as Record<string, string>)[key] ?? css;
}

export function makeTheme(scheme: ColorScheme, wide: boolean, step: Theme['step'] = wide ? 'tablet' : 'phone'): Theme {
  const scale = type[step];
  const palette = colors[scheme];
  const card = shadows.card[scheme];
  const pop = shadows.pop;
  return {
    scheme,
    colors: palette,
    wide,
    step,
    text: (token, opts = {}) => {
      const t = scale[token];
      const weight = (opts.weight ?? t.fontWeight) as FontWeight;
      return { fontSize: t.fontSize, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing, ...face(opts.family, weight, opts.italic) };
    },
    radii,
    spacing,
    cardShadow: card,
    shadow: {
      card: card ? { boxShadow: card.boxShadow } : {},
      pop: { boxShadow: pop.boxShadow },
    },
    focusRing: { outlineWidth: 3, outlineStyle: 'solid', outlineColor: palette.accent, outlineOffset: 3 },
    color: (css) => resolveColor(css, palette),
  };
}

// Made once, so a theme is a stable object (safe in memo and effect deps). One per width
// band: phone, tablet text below md, tablet text at md and up, desktop.
const themes = (scheme: ColorScheme) => [
  makeTheme(scheme, false, 'phone'),
  makeTheme(scheme, false, 'tablet'),
  makeTheme(scheme, true, 'tablet'),
  makeTheme(scheme, true, 'desktop'),
] as const;
const THEMES = { light: themes('light'), dark: themes('dark') };

/** The theme for the system colour scheme (light when the system doesn't say) and width. */
export function useTheme(): Theme {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const { width } = useWindowDimensions();
  const band = width >= breakpoints.desktop ? 3 : width >= breakpoints.md ? 2 : width >= breakpoints.tablet ? 1 : 0;
  return THEMES[scheme][band];
}
