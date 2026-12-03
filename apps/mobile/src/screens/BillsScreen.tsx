import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Stack } from 'expo-router';
import type { BillListItem } from '@congress/api/types';
import { fmtDate, label, ordinal } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import type { BillsParams } from '@congress/core/routeParams';
import { billHref } from '@congress/core/routes';
import { stageFromLatest } from '@congress/core/status';
import { billKey, useBillsView, type BillsView } from '@congress/core/views/bills';
import { useTheme } from '../theme';
import { Button, Notice } from '@congress/ui';
import { Screen, Text } from '@congress/ui/native';

// The Bills list (/): the shared view-model (useBillsView: the generated list endpoints
// through the proxy, per-bill sponsor lookups, paging), drawn with plain React Native.
// The full screen (filters, sorts, chips, the design-system rows) comes with #29.

function errorText(e: unknown): string {
  if (e && typeof e === 'object') {
    const { status, data } = e as { status?: unknown; data?: unknown };
    const msg = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : '';
    if (status !== undefined) return `Couldn’t load bills (${String(status)}${msg ? `: ${msg}` : ''}).`;
  }
  return 'Couldn’t load bills.';
}

function BillRow({ bill, view }: { bill: BillListItem; view: BillsView }) {
  const t = useTheme();
  const nav = useNavigator();
  const sponsor = view.details.get(billKey(bill))?.sponsor;
  const action = bill.latestAction;
  const name = label(bill.type, bill.number);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${name}: ${bill.title}`}
      onPress={() => nav.push(billHref(bill.congress, bill.type, bill.number))}
      style={({ pressed }) => ({
        backgroundColor: pressed ? t.colors.surface2 : t.colors.surface,
        borderColor: t.colors.border,
        borderWidth: 1,
        borderRadius: t.radii.card,
        padding: t.spacing.unit * 3.5,
        gap: t.spacing.unit,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.unit * 2 }}>
        <Text token="small" weight={600} tone="accent">
          {name}
        </Text>
        <View style={{ backgroundColor: t.colors.accentSoft, borderRadius: t.radii.tag, paddingHorizontal: t.spacing.tagX, paddingVertical: t.spacing.tagY }}>
          <Text token="caption" tone="accent">
            {stageFromLatest(action)}
          </Text>
        </View>
        <Text token="small" tone="muted" style={{ marginLeft: 'auto' }}>
          {fmtDate(action?.actionDate)}
        </Text>
      </View>
      <Text weight={500} numberOfLines={3}>
        {bill.title}
      </Text>
      {action?.text ? (
        <Text token="small" tone="muted" numberOfLines={2}>
          {action.text}
        </Text>
      ) : null}
      {sponsor?.fullName ? (
        <Text token="small" tone="muted" numberOfLines={1}>
          Sponsor: {sponsor.fullName}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function BillsScreen({ params }: { params: BillsParams }) {
  const t = useTheme();
  const nav = useNavigator();
  const view = useBillsView(params);
  const { offset, limit, total, query } = view;
  const pad = t.spacing.card;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Bills' }} />
      <FlatList
        data={view.body === 'list' || view.body === 'counting' ? view.shown : []}
        keyExtractor={billKey}
        renderItem={({ item }) => <BillRow bill={item} view={view} />}
        contentContainerStyle={{ padding: pad, gap: t.spacing.stack }}
        style={{ opacity: view.stale ? 0.6 : 1 }}
        refreshControl={<RefreshControl refreshing={query.isFetching && !!query.data} onRefresh={() => void query.refetch()} tintColor={t.colors.accent} />}
        ListHeaderComponent={
          <View style={{ gap: t.spacing.stack, marginBottom: t.spacing.unit }}>
            <Text token="display" family="serif" accessibilityRole="header">
              Bills
            </Text>
            <Text tone="muted">
              {query.data ? `${total.toLocaleString('en-US')} measures in the ${ordinal(view.congress)} Congress, recently updated first.` : `The ${ordinal(view.congress)} Congress.`}
            </Text>
            {view.demoKey ? <Notice tone="warning">The server is on the shared DEMO_KEY: sponsors and supporter counts are skipped.</Notice> : null}
          </View>
        }
        ListEmptyComponent={
          view.body === 'loading' ? (
            <ActivityIndicator style={{ marginTop: 32 }} color={t.colors.accent} accessibilityLabel="Loading bills" />
          ) : view.body === 'error' ? (
            <Notice tone="danger">{errorText(query.error)}</Notice>
          ) : view.body === 'empty' ? (
            <Text tone="muted">No bills match.</Text>
          ) : undefined
        }
        ListFooterComponent={
          total > limit ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: t.spacing.unit * 2 }}>
              <Button isDisabled={offset === 0} onPress={() => nav.push(view.pageHref(Math.max(0, offset - limit)), { scroll: false })}>
                Newer
              </Button>
              <Text token="small" tone="muted">
                {offset + 1}–{Math.min(offset + limit, total)} of {total.toLocaleString('en-US')}
              </Text>
              <Button isDisabled={offset + limit >= total} onPress={() => nav.push(view.pageHref(offset + limit), { scroll: false })}>
                Older
              </Button>
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}
