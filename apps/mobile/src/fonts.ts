import { useFonts } from 'expo-font';
import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular';
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold';
import { SourceSerif4_400Regular } from '@expo-google-fonts/source-serif-4/400Regular';
import { SourceSerif4_500Medium } from '@expo-google-fonts/source-serif-4/500Medium';
import { SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4/600SemiBold';
import { SourceSerif4_700Bold } from '@expo-google-fonts/source-serif-4/700Bold';
import { FACES } from './theme';

// The design system's faces, as next/font loads them on the web (apps/web/app/layout.tsx):
// Public Sans and Source Serif 4, upright, in the four weights tokens.css uses (normal,
// medium, semibold, bold). Each weight file is imported on its own so only these ship.
const FILES = {
  PublicSans_400Regular,
  PublicSans_500Medium,
  PublicSans_600SemiBold,
  PublicSans_700Bold,
  SourceSerif4_400Regular,
  SourceSerif4_500Medium,
  SourceSerif4_600SemiBold,
  SourceSerif4_700Bold,
} satisfies Record<(typeof FACES)[keyof typeof FACES][keyof (typeof FACES)['sans']], number>;

/** [loaded, error]: the splash screen stays up until the faces are in (or failed). */
export const useAppFonts = () => useFonts(FILES);
