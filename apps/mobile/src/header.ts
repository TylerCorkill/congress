import type { NativeStackNavigationOptions } from 'expo-router';
import { useTheme } from './theme';

// The native stack header, the same on every screen that has one (the tab stacks and the
// not-found screen): the web's masthead, which stays dark in both schemes, with
// on-masthead title and buttons.
export function useHeaderOptions(): NativeStackNavigationOptions {
  const t = useTheme();
  // Only the title's face and size: Libre Caslon Text has one weight, and the native
  // header ignores line height and letter spacing.
  const { fontFamily, fontSize } = t.text('item', { family: 'serif' });
  return {
    headerStyle: { backgroundColor: t.colors.masthead },
    headerTintColor: t.colors.onMasthead,
    headerTitleStyle: { fontFamily, fontSize, color: t.colors.onMasthead },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    statusBarStyle: 'light',
    // Dark in both schemes, like the masthead, so iOS draws its glass back and share
    // buttons dark under the light icons (by default it follows the app's theme).
    headerUserInterfaceStyle: 'dark',
    contentStyle: { backgroundColor: t.colors.bg },
  };
}
