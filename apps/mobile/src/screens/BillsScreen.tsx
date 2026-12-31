import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import type { BillListItem } from '@congress/api/types';
import { billStage, sponsorName, stageText, supportersText } from '@congress/core/bills';
import { fmtDate, label, ordinal } from '@congress/core/format';
import type { BillsParams } from '@congress/core/routeParams';
import { billHref } from '@congress/core/routes';
import { BILL_LIMITS, billKey, billSortOptions, billTypeOptions, useBillsView, type BillRowDetail, type BillsChamber, type BillsView } from '@congress/core/views/bills';
import { Button, Empty, Loading, Pagination, SearchField, SegmentedControl, Select, TextField } from '@congress/ui';
import { MIN_TOUCH, Screen, Text, useTheme } from '@congress/ui/native';
import { hideChartTip } from '~/charts';
import { ErrorBox, openExternal } from '~/components/common';
import { BillStage, SponsorLine, SupportersChip } from './bills';
import { CongressPicker, DemoBanner, FilterChips, FilterGroup, FilterPanel, FiltersButton, Footer, PageHeader, RowLink, Sheet } from './kit';
import { useSideInsets } from '~/insets';

// The Bills list (/): useBillsView (@congress/core/views/bills) drawn natively, at parity
// with apps/web/components/views/BillsView.tsx: Chamber / Type / Updated / Sort / "Filter
// this page" filters (a sheet on phones, a rail on tablets) as route params, chips that
// drop them, stage pills, supporter counts (skipped on the DEMO_KEY), paging with "Per page".

export function BillsScreen({ params }: { params: BillsParams }) {
  const t = useTheme();
  const sides = useSideInsets();
  const v = useBillsView(params);
  const { query, bills, chips, offset, limit, total } = v;
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);

  // Paging changes this screen's params in place (src/navigation.tsx): start the new page at the top.
  const listRef = useRef<FlatList<BillsView['shown'][number]>>(null);
  useEffect(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), [offset]);

  const filters = <BillFilters key={`${v.from}|${v.to}`} v={v} />;

  let empty: ReactNode = null;
  if (v.body === 'loading') empty = <Loading msg="Loading bills…" />;
  else if (v.body === 'error') empty = <ErrorBox error={query.error} />;
  else if (v.body === 'counting') empty = <Loading msg={`Counting supporters… ${v.counted} of ${bills.length}`} />;
  else if (v.body === 'empty') empty = <Empty>{v.needle ? 'No bills on this page match.' : 'No bills match these filters.'}</Empty>;

  const header = (
    <View style={{ gap: 14, marginBottom: 4 }}>
      <DemoBanner />
      <PageHeader
        eyebrow={`${ordinal(v.congress)} Congress`}
        title="Bills"
        actions={
          <>
            {!t.wide && <FiltersButton ref={filtersButton} count={chips.length} onPress={() => setSheet(true)} />}
            <Pressable accessibilityRole="link" accessibilityHint="Opens in the browser" onPress={() => openExternal(v.siteHref)} style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}>
              <Text token="control" weight={500} tone="accent">
                Open this list on congress.gov
              </Text>
            </Pressable>
          </>
        }
      />
      <FilterChips chips={chips} />
    </View>
  );

  const list = (
    <FlatList
      ref={listRef}
      data={v.body === 'list' ? v.shown : []}
      keyExtractor={billKey}
      renderItem={({ item, index }) => <BillResult b={item} first={index === 0} detail={v.details.get(billKey(item))} enrich={v.enrich} />}
      contentContainerStyle={{ padding: t.wide ? 0 : 16, paddingTop: t.wide ? 0 : 16, paddingBottom: 32, gap: t.wide ? 0 : 8 }}
      style={{ flex: 1 }}
      onScrollBeginDrag={() => hideChartTip()}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={query.isFetching && !!query.data && !v.stale} onRefresh={() => void query.refetch()} tintColor={t.colors.accent} colors={[t.colors.accent]} />}
      ListHeaderComponent={t.wide ? undefined : header}
      ListEmptyComponent={empty ? <View style={{ paddingVertical: 8 }}>{empty}</View> : undefined}
      ListFooterComponent={
        <View style={{ gap: 16, marginTop: 16 }}>
          {!query.error && bills.length > 0 && <Pagination offset={offset} size={limit} total={total} hrefFor={v.pageHref} sizes={BILL_LIMITS} onSizeChange={v.setLimit} />}
          <Footer />
        </View>
      }
    />
  );

  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'Bills' }} />
      {t.wide ? (
        <View style={{ flex: 1, padding: 24, gap: 16 }}>
          {header}
          <View style={{ flex: 1, flexDirection: 'row', gap: 24 }}>
            <ScrollView style={{ width: 280, flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
              {filters}
            </ScrollView>
            <View accessibilityLabel="Results" style={{ flex: 1, opacity: v.stale ? 0.6 : 1 }}>
              {list}
            </View>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, opacity: v.stale ? 0.6 : 1 }}>{list}</View>
      )}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        {filters}
      </Sheet>
    </Screen>
  );
}

// ---------- filters ----------

const isDay = (s: string) => s === '' || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)));

function BillFilters({ v }: { v: BillsView }) {
  const t = useTheme();
  const { chamber, type, from, to, sort, demoKey, q, setQ } = v;
  // Dates apply with Apply or the return key (YYYY-MM-DD; the web's date inputs).
  const [range, setRange] = useState({ from, to });
  const valid = isDay(range.from) && isDay(range.to);
  const apply = () => valid && v.setRange(range);
  const noDates = type === 'law';
  return (
    <FilterPanel clearHref={v.clearHref}>
      <CongressPicker path="/" congress={v.congress} />
      <FilterGroup legend="Chamber">
        <SegmentedControl
          aria-label="Chamber"
          options={[
            ['both', 'Both'],
            ['house', 'House'],
            ['senate', 'Senate'],
          ]}
          value={chamber}
          onChange={(c: BillsChamber) => v.setChamber(c)}
        />
      </FilterGroup>
      <FilterGroup legend="Type">
        <View accessibilityRole="radiogroup" accessibilityLabel="Type">
          {billTypeOptions(chamber).map((o) => {
            const on = type === o.id;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={o.code ? `${o.label}, ${o.code}` : o.label}
                testID={`type-${o.id || 'all'}`}
                onPress={() => !on && v.setType(o.id)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH, opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: on ? t.colors.accent : t.colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.accent }} />}
                </View>
                <Text token="control" style={{ flex: 1 }}>
                  {o.label}
                </Text>
                {o.code ? (
                  <Text token="small" tone="muted">
                    {o.code}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </FilterGroup>
      <FilterGroup legend="Updated">
        {(['from', 'to'] as const).map((k) => (
          <TextField
            key={k}
            label={k === 'from' ? 'From' : 'To'}
            placeholder="YYYY-MM-DD"
            value={range[k]}
            isDisabled={noDates}
            onChange={(s) => setRange((r) => ({ ...r, [k]: s.trim() }))}
            onSubmit={apply}
            autoComplete="off"
          />
        ))}
        {noDates ? (
          <Text token="small" tone="muted">
            The laws list has no date filter.
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Button onPress={apply} isDisabled={!valid || (range.from === from && range.to === to)}>
              Apply dates
            </Button>
            {!valid && (
              <Text token="small" tone="danger">
                Use YYYY-MM-DD.
              </Text>
            )}
          </View>
        )}
      </FilterGroup>
      <Select label="Sort" options={billSortOptions(demoKey)} value={sort} onChange={v.setSort} />
      <SearchField label="Filter this page" value={q} onChange={setQ} placeholder="Titles, sponsors, actions…" autoComplete="off" />
    </FilterPanel>
  );
}

// ---------- rows ----------

function BillResult({ b, first, detail, enrich }: { b: BillListItem; first: boolean; detail: BillRowDetail | null | undefined; enrich: boolean }) {
  const t = useTheme();
  const stage = billStage(b);
  const sponsor = detail?.sponsor;
  const name = label(b.type, b.number);
  const n = detail === undefined ? undefined : (detail?.supporters ?? null);
  const a11y = [
    `${name}: ${b.title}`,
    stageText(stage),
    sponsor ? `Sponsor ${sponsorName(sponsor)}` : '',
    enrich && n !== undefined ? supportersText(n) : '',
    b.latestAction ? `${fmtDate(b.latestAction.actionDate)}: ${b.latestAction.text}` : '',
  ]
    .filter(Boolean)
    .join('. ');
  // Phones: a card per bill; tablets: rows in one card, like the web's table.
  const box = t.wide
    ? { borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: 20, paddingVertical: 16 }
    : { borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border, backgroundColor: t.colors.surface, borderRadius: t.radii.card, paddingHorizontal: 14, paddingVertical: 12 };
  return (
    <RowLink href={billHref(b.congress, String(b.type).toLowerCase(), b.number)} label={a11y} testID="bill-row" style={[box, { gap: 4 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text weight={700} tone="accent" num>
          {name}
        </Text>
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {enrich && <SupportersChip n={n} />}
          <BillStage stage={stage} />
        </View>
      </View>
      <Text weight={500}>{b.title}</Text>
      {sponsor ? <SponsorLine s={sponsor} link={false} /> : null}
      {b.latestAction ? (
        <Text token="small" tone="muted" numberOfLines={t.wide ? undefined : 2}>
          <Text token="small" num>
            {fmtDate(b.latestAction.actionDate)}
          </Text>{' '}
          · {b.latestAction.text}
        </Text>
      ) : null}
    </RowLink>
  );
}
