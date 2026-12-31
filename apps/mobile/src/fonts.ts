import { useFonts } from 'expo-font';
import { Karla_400Regular } from '@expo-google-fonts/karla/400Regular';
import { Karla_700Bold } from '@expo-google-fonts/karla/700Bold';
import { LibreCaslonText_400Regular } from '@expo-google-fonts/libre-caslon-text/400Regular';
import { LibreCaslonText_400Regular_Italic } from '@expo-google-fonts/libre-caslon-text/400Regular_Italic';
import { FACES } from './theme';

// The design system's faces, as next/font loads them on the web (apps/web/app/layout.tsx):
// Karla 400 and 700, Libre Caslon Text 400 upright and italic. The theme's `face()` maps
// every weight onto these. Each file is imported on its own so only these ship.
const FILES = {
  Karla_400Regular,
  Karla_700Bold,
  LibreCaslonText_400Regular,
  LibreCaslonText_400Regular_Italic,
} satisfies Record<(typeof FACES)[keyof typeof FACES][keyof (typeof FACES)['sans']] | 'LibreCaslonText_400Regular_Italic', number>;

/** [loaded, error]: the splash screen stays up until the faces are in (or failed). */
export const useAppFonts = () => useFonts(FILES);
