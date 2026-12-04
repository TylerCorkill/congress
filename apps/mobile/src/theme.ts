// The app theme is @congress/ui's native theme (packages/ui/src/native/theme.ts): the
// design tokens for the system colour scheme and window width, and the font faces that
// src/fonts.ts loads. Re-exported so the shell's `~/theme` imports keep working; new code
// can import from '@congress/ui/native' directly.
export { FACES, face, makeTheme, useTheme } from '@congress/ui/native';
export type { FontFamily, FontWeight, Theme } from '@congress/ui/native';
