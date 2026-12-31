import '~/config'; // sets the API origin before anything can request
import { Stack } from 'expo-router';
import { useHeaderOptions } from '~/header';
import { AppProviders } from '~/providers';

// Root: the providers, then the tab navigator ((tabs)) and the unmatched-route screen.
export default function RootLayout() {
  const header = useHeaderOptions();
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="+not-found" options={{ headerShown: true, ...header }} />
      </Stack>
    </AppProviders>
  );
}
