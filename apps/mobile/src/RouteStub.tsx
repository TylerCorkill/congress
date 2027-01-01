import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useTheme } from './theme';
import { Screen, Text } from '@congress/ui/native';
import { useSideInsets } from './insets';

export function NotFound() {
  const t = useTheme();
  const sides = useSideInsets();
  // An unmatched deep link keeps Expo Router's groups: show the path as the web has it.
  const path = usePathname().replace(/\/\([^/]*\)/g, '') || '/';
  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'Not found' }} />
      <View style={{ padding: t.spacing.card, gap: t.spacing.stack }}>
        <Text token="panel" family="serif" accessibilityRole="header">
          Not found
        </Text>
        <Text tone="muted">Nothing lives at {path}.</Text>
      </View>
    </Screen>
  );
}
