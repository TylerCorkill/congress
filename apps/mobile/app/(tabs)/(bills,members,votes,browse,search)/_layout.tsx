import { Stack } from 'expo-router';
import { useTheme } from '~/theme';

// Each tab's stack. Every route in this folder belongs to all five tabs (Expo Router's
// shared routes), so a detail page opens on top of whichever tab it was opened from; each
// tab starts at its own list (src/navigation.tsx has the rules).
export const unstable_settings = {
  bills: { initialRouteName: 'index' },
  members: { initialRouteName: 'members' },
  votes: { initialRouteName: 'votes' },
  browse: { initialRouteName: 'browse/index' },
  search: { initialRouteName: 'search' },
};

export default function TabStack() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        // The navy masthead of the web, with the serif titles.
        headerStyle: { backgroundColor: t.colors.navy },
        headerTintColor: t.colors.onNavy,
        headerTitleStyle: { fontFamily: t.text('heading', { family: 'serif' }).fontFamily, fontSize: t.text('heading').fontSize, color: t.colors.onNavy },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: t.colors.bg },
      }}
    />
  );
}
