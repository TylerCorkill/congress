import { Platform, ScrollView, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useTheme } from './theme';
import { Card } from '@congress/ui';
import { Screen, Text } from '@congress/ui/native';

// A route whose screen isn't built yet: its title, the issue that builds it, and the
// params as @congress/core/routeParams parsed them (null: no such record, as the web's
// notFound()). The route itself is final, so links and deep links already resolve.
export function RouteStub({ title, parsed, issue }: { title: string; parsed: object | null; issue: '#29' | '#30' }) {
  const t = useTheme();
  const pathname = usePathname();
  if (!parsed) return <NotFound />;
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.card, gap: t.spacing.stack * 2 }}>
        <Text token="displaySm" family="serif" accessibilityRole="header">
          {title}
        </Text>
        <Text tone="muted">This screen is coming ({issue}). Its route and parameters are already wired.</Text>
        <Card padded>
          <Text token="label" tone="muted">
            PATH
          </Text>
          <Text token="small">{pathname}</Text>
          <View style={{ height: t.spacing.stack }} />
          <Text token="label" tone="muted">
            PARSED PARAMS
          </Text>
          <Text token="small" style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }}>
            {JSON.stringify(parsed, null, 2)}
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

export function NotFound() {
  const t = useTheme();
  const pathname = usePathname();
  return (
    <Screen style={{ padding: t.spacing.card, gap: t.spacing.stack }}>
      <Stack.Screen options={{ title: 'Not found' }} />
      <Text token="title" family="serif" accessibilityRole="header">
        Not found
      </Text>
      <Text tone="muted">Nothing lives at {pathname}.</Text>
    </Screen>
  );
}
