import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import type { BillsParams } from '@congress/core/routeParams';
import { BILL_LIMITS, billSortOptions, billTypeOptions, useBillsView, type BillsChamber, type BillsView } from '@congress/core/views/bills';
import { useCongressCounts } from '@congress/core/views/congressCounts';
import { Button, CountList, Empty, Frame, LoadingRows, Pager, RadioGroup, RecordRow, SearchField, Select, TextField } from '@congress/ui';
import { MIN_TOUCH, Screen, Text, useTheme } from '@congress/ui/native';
import { hideChartTip } from '~/charts';
import { ErrorBox, openExternal } from '~/components/common';
import { CongressPicker, DemoBanner, FilterChips, FilterGroup, FilterPanel, FiltersButton, Footer, PageHeader, Sheet, TextLink } from './kit';
import { useSideInsets } from '~/insets';

// The Bills list (/): useBillsView (@congress/core/views/bills) drawn natively, saying what
// the web page says (apps/web/components/views/BillsView.tsx): the title, the "This Congress
// so far" frame on the first page, "Filter this page" and the chamber, the other filters (a
// sheet on phones, a column on tablets), chips that drop them, the count line, the library's
// record rows with status sentences, and the pager. The list stays virtualized: everything
// above the rows is its header.

export function BillsScreen({ params }: { params: BillsParams }) {
  const t = useTheme();
  const sides = useSideInsets();
  const v = useBillsView(params);
  const { query, bills, chips, offset, limit, total, stale, rows } = v;
  // the whole Congress's totals, over the first page only
  const soFar = useCongressCounts(v.congress, { skip: offset > 0 });
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);

  // Paging changes this screen's params in place (src/navigation.tsx): start the new page at the top.
  const listRef = useRef<FlatList<BillsView['rows'][number]>>(null);
  useEffect(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), [offset]);

  const filters = <BillFilters key={`${v.from}|${v.to}`} v={v} />;

  let empty: ReactNode = null;
  if (v.body === 'loading') empty = <LoadingRows rows={6} label="Loading bills…" />;
  else if (v.body === 'error') empty = <ErrorBox error={query.error} />;
  else if (v.body === 'counting') empty = <LoadingRows rows={6} label={v.countingText} />;
  else if (v.body === 'empty') empty = <Empty>{v.needle ? 'No bills on this page match.' : 'No bills match these filters.'}</Empty>;

  const header = (
    <View style={{ gap: 16, paddingBottom: 12 }}>
      <DemoBanner />
      <PageHeader title="Bills" />
      {soFar && (
        <Frame title={soFar.title}>
          <CountList counts={soFar.counts} />
        </Frame>
      )}
      <Text token="section" family="serif" accessibilityRole="header">
        Latest on bills
      </Text>
      <SearchField label="Filter this page" value={v.q} onChange={v.setQ} autoComplete="off" />
      <RadioGroup
        label="From"
        options={[
          ['both', 'Both'],
          ['house', 'House'],
          ['senate', 'Senate'],
        ]}
        value={v.chamber}
        onChange={(c: BillsChamber) => v.setChamber(c)}
      />
      {!t.wide && (
        <View style={{ flexDirection: 'row' }}>
          <FiltersButton ref={filtersButton} count={v.moreCount} onPress={() => setSheet(true)} />
        </View>
      )}
      <FilterChips chips={chips} />
      <View accessibilityLiveRegion="polite">
        {v.countLine ? (
          <Text token="small" tone="muted" num>
            {v.countLine}
          </Text>
        ) : null}
      </View>
    </View>
  );

  const list = (
    <FlatList
      ref={listRef}
      data={v.body === 'list' ? rows : []}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) => <BillRow row={item} dimmed={stale} />}
      contentContainerStyle={{ padding: t.wide ? 0 : 16, paddingBottom: 32 }}
      style={{ flex: 1 }}
      onScrollBeginDrag={() => hideChartTip()}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={query.isFetching && !!query.data && !stale} onRefresh={() => void query.refetch()} tintColor={t.colors.accent} colors={[t.colors.accent]} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty ? <View>{empty}</View> : undefined}
      ListFooterComponent={
        <View style={{ gap: 16, paddingTop: 16, borderTopWidth: v.body === 'list' ? 1 : 0, borderTopColor: t.colors.border }}>
          {!query.error && <Pager offset={offset} size={limit} total={total} hrefFor={v.pageHref} />}
          <Text token="small">
            See{' '}
            <TextLink href={`/fingerprint/${v.congress}`} token="small">
              what this Congress works on
            </TextLink>
            , by subject, state and party.
          </Text>
          <Pressable accessibilityRole="link" accessibilityHint="Opens in the browser" onPress={() => openExternal(v.siteHref)} style={{ minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text token="small" tone="accent" style={{ textDecorationLine: 'underline' }}>
              Open this list on congress.gov
            </Text>
          </Pressable>
          <Footer />
        </View>
      }
    />
  );

  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'Bills' }} />
      {t.wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 24, padding: 24, paddingBottom: 0 }}>
          <ScrollView style={{ width: 280, flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            {filters}
          </ScrollView>
          <View style={{ flex: 1 }}>{list}</View>
        </View>
      ) : (
        list
      )}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        {filters}
      </Sheet>
    </Screen>
  );
}

// The library's row. Beside the tablet's filter column there is only room for the phone's layout.
function BillRow({ row, dimmed }: { row: BillsView['rows'][number]; dimmed: boolean }) {
  const t = useTheme();
  const { key: _key, status, ...rest } = row;
  return (
    <RecordRow
      {...rest}
      testID="bill-row"
      statusLayout="sentence"
      stacked={t.wide}
      // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider
      status={status && (status.plain ? status.text : <Text numberOfLines={t.step === 'phone' ? 2 : 3}>{status.text}</Text>)}
      style={dimmed && { opacity: 0.6 }}
    />
  );
}

// ---------- filters ----------

const isDay = (s: string) => s === '' || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)));

function BillFilters({ v }: { v: BillsView }) {
  const { chamber, type, from, to, sort, demoKey, setQ } = v;
  // Dates apply with Apply or the return key (YYYY-MM-DD; the web's date inputs).
  const [range, setRange] = useState({ from, to });
  const valid = isDay(range.from) && isDay(range.to);
  const apply = () => valid && v.setRange(range);
  const noDates = type === 'law';
  return (
    <FilterPanel clearHref={v.resetHref} onClear={() => setQ('')}>
      <CongressPicker path="/" congress={v.congress} />
      <Select
        label="Type"
        options={billTypeOptions(chamber).map((o) => ({ id: o.id, label: o.code ? `${o.label} (${o.code})` : o.label, testID: `type-${o.id || 'all'}` }))}
        value={type}
        onChange={v.setType}
      />
      <FilterGroup legend="Updated">
        {(['from', 'to'] as const).map((k) => (
          <TextField
            key={k}
            label={k === 'from' ? 'Updated from' : 'Updated to'}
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
      <Select label="Per page" options={BILL_LIMITS.map((n) => ({ id: String(n), label: String(n) }))} value={String(v.limit)} onChange={(n) => v.setLimit(Number(n))} />
    </FilterPanel>
  );
}
