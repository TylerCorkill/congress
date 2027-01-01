import { Stack } from 'expo-router';
import { useHeaderOptions } from '~/header';

// Each tab's stack. Every route in this folder belongs to all five tabs (Expo Router's
// shared routes), so a detail page opens on top of whichever tab it was opened from; each
// tab starts at its own list (src/navigation.tsx has the rules).
export const unstable_settings = {
  bills: { anchor: 'index' },
  members: { anchor: 'members' },
  votes: { anchor: 'votes' },
  browse: { anchor: 'browse/index' },
  search: { anchor: 'search' },
};

export default function TabStack() {
  const header = useHeaderOptions();
  return <Stack screenOptions={header} />;
}
