import { Platform, ScrollView, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { useTheme } from './theme';
import { Card, Screen, Txt } from './ui';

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
        <Txt token="display" family="serif" accessibilityRole="header">
          {title}
        </Txt>
        <Txt tone="muted">This screen is coming ({issue}). Its route and parameters are already wired.</Txt>
        <Card>
          <Txt token="label" tone="muted">
            PATH
          </Txt>
          <Txt token="small">{pathname}</Txt>
          <View style={{ height: t.spacing.stack }} />
          <Txt token="label" tone="muted">
            PARSED PARAMS
          </Txt>
          <Txt token="small" style={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }}>
            {JSON.stringify(parsed, null, 2)}
          </Txt>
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
      <Txt token="title" family="serif" accessibilityRole="header">
        Not found
      </Txt>
      <Txt tone="muted">Nothing lives at {pathname}.</Txt>
    </Screen>
  );
}
