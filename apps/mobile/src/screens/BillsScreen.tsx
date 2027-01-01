import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Stack } from 'expo-router';
import type { BillsParams } from '@congress/core/routeParams';
import { BILL_LIMITS, billSortOptions, billTypeOptions, useBillsView, type BillsChamber, type BillsView } from '@congress/core/views/bills';
import { useCongressCounts } from '@congress/core/views/congressCounts';
import { toError } from '@congress/core/fetching';
import { Button, CountList, Empty, ErrorBox, Frame, LoadingRows, Pager, RadioGroup, RecordRow, SearchField, Select, TextField } from '@congress/ui';
import { MIN_TOUCH, Screen, StackRows, Text, useLargeText, useTheme } from '@congress/ui/native';
import { useAnnounce } from '~/announce';
import { hideChartTip } from '~/charts';
import { openExternal } from '~/components/common';
import { CongressPicker, DemoBanner, FilterChips, FilterGroup, FilterPanel, FiltersButton, Footer, NothingYet, PageHeader, Sheet, STACK_FROM, TextLink } from './kit';
import { useSideInsets } from '~/insets';
import { FrontLeadStory, FrontStories } from './FrontPage';
import { useKeepRow, VIEWABLE } from './keepRow';

export { FOLLOW_MS, ROW_SETTLE_MS } from './keepRow';

// The Bills list (/): useBillsView (@congress/core/views/bills) drawn natively, saying what
// the web page says (apps/web/components/views/BillsView.tsx): the title, the "This Congress
// so far" frame on the first page (beside the title from 1100), "Filter this page" and the
// chamber (side by side from 700), the other filters in a sheet, chips that drop them, the
// count line, the library's record rows with status sentences, and the pager. With a front page
// (useBillsView's `frontPage`, ./FrontPage.tsx), its lead takes the title's place and the other
// stories follow the frame, all in the list's header; one that arrives, or that a filter takes
// away, leaves the reader where they were. The list stays
// virtualized: everything above the rows is its header. A change of width keeps the row at
// the top of the screen there.

// Holds the first row on screen still when what is above it changes (VirtualizedList counts
// the header itself).
const FIRST_ROW = { minIndexForVisible: 0 };

// the list already has its gutters; the box's own margin would set it in twice
const IN_PAGE = { margin: 0 };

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
  useAnnounce(v.countLine);
  const { lead, more, loading: frontLoading, refetch: refetchFront } = v.frontPage;
  // The front page comes in above the rows after they do: a reader who has scrolled stays on them.
  const [moved, setMoved] = useState(false);
  // It belongs to the unfiltered first page. A filter takes it from above the controls and
  // clearing brings it back: either way the controls stay where they were on the screen.
  const onFrontPage = offset === 0 && chips.length === 0;
  const scrollY = useRef(0);
  const filtered = JSON.stringify([params.congress, params.chamber, params.type, params.sort, params.from, params.to]);
  const controls = useRef<{ y: number; shown: boolean; filtered: string }>(undefined);
  const keep = useKeepRow(listRef, v.body === 'list' ? rows.length : 0);

  const { fontScale } = useWindowDimensions();
  const large = useLargeText();
  const stack = fontScale >= STACK_FROM;
  const beside = t.step === 'desktop' && !large;
  const across = t.step !== 'phone' && !stack;
  const gutter = t.step === 'phone' ? 16 : t.step === 'tablet' ? 32 : 40;

  const filters = <BillFilters key={`${v.from}|${v.to}`} v={v} />;

  let empty: ReactNode = null;
  if (v.body === 'loading') empty = <LoadingRows rows={6} label="Loading bills…" />;
  else if (v.body === 'error') empty = <ErrorBox style={IN_PAGE} action={<Button onPress={() => void query.refetch()}>Try again</Button>}>{toError(query.error).message}</ErrorBox>;
  else if (v.body === 'counting') empty = <LoadingRows rows={6} label={v.countingText} />;
  else if (v.body === 'empty') empty = v.notYet ? <NothingYet {...v.notYet} /> : <Empty>{v.needle ? 'No bills on this page match.' : 'No bills match these filters.'}</Empty>;

  const onControlsLayout = (e: LayoutChangeEvent) => {
    const { y } = e.nativeEvent.layout;
    const was = controls.current;
    const shown = !!lead;
    controls.current = { y, shown, filtered };
    // Not a late arrival (the list holds its own place then) nor a new page (that starts at the top).
    if (was && was.shown !== shown && was.filtered !== filtered && scrollY.current > 0) {
      listRef.current?.scrollToOffset({ offset: Math.max(0, scrollY.current + y - was.y), animated: false });
    }
  };

  const header = (
    <View style={{ gap: 16, paddingBottom: 12 }} onLayout={keep.onHeaderLayout}>
      <DemoBanner />
      {/* The same two children at every width, so a rotation redraws nothing from scratch. */}
      <View style={beside ? { flexDirection: 'row', alignItems: 'flex-start', gap: 64 } : { flexDirection: 'column', alignItems: 'stretch', gap: 16 }}>
        <View style={beside && { flex: 1 }}>{lead ? <FrontLeadStory lead={lead} /> : <PageHeader title="Bills" />}</View>
        {soFar && (
          <View style={beside && { width: 350 }}>
            <Frame title={soFar.title}>
              <CountList counts={soFar.counts} />
            </Frame>
          </View>
        )}
      </View>
      {frontLoading && <LoadingRows rows={3} label="Loading recent votes and laws" />}
      {more.length > 0 && <FrontStories stories={more} across={across} />}
      {/* Marks where the controls start, taking no room of its own. */}
      <View testID="bills-controls" collapsable={false} style={{ height: 0, marginBottom: -16 }} onLayout={onControlsLayout} />
      <Text token="section" family="serif" accessibilityRole="header">
        Latest on bills
      </Text>
      <View style={across ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 24 } : { gap: 16 }}>
        <View style={across && { width: 300 }}>
          <SearchField label="Filter this page" value={v.q} onChange={v.setQ} autoComplete="off" />
        </View>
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
      </View>
      <View style={{ flexDirection: 'row' }}>
        <FiltersButton ref={filtersButton} count={v.moreCount} onPress={() => setSheet(true)} />
      </View>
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
      testID="bills-list"
      data={v.body === 'list' ? rows : []}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) => <BillRow row={item} dimmed={stale} stack={stack} />}
      contentContainerStyle={{ width: '100%', maxWidth: 1200, alignSelf: 'center', padding: gutter, paddingBottom: 32 }}
      style={{ flex: 1 }}
      onScrollBeginDrag={() => {
        hideChartTip();
        keep.onScrollBeginDrag();
      }}
      onScroll={(e) => {
        scrollY.current = e.nativeEvent.contentOffset.y;
        setMoved(scrollY.current > 0);
        keep.onScroll(e);
      }}
      maintainVisibleContentPosition={moved && onFrontPage ? FIRST_ROW : undefined}
      onContentSizeChange={keep.onContentSizeChange}
      scrollEventThrottle={100}
      onViewableItemsChanged={keep.onViewableItemsChanged}
      viewabilityConfig={VIEWABLE}
      onScrollToIndexFailed={keep.onScrollToIndexFailed}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={query.isFetching && !!query.currentData} onRefresh={() => {
        void query.refetch();
        refetchFront();
      }} tintColor={t.colors.accent} colors={[t.colors.accent]} />}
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
      <StackRows value={stack}>{list}</StackRows>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        {filters}
      </Sheet>
    </Screen>
  );
}

// The library's row: three columns from 700, stacked below that and with large text.
function BillRow({ row, dimmed, stack }: { row: BillsView['rows'][number]; dimmed: boolean; stack: boolean }) {
  const t = useTheme();
  const { key: _key, status, ...rest } = row;
  return (
    <RecordRow
      {...rest}
      testID="bill-row"
      statusLayout="sentence"
      // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider, and
      // with large text is whole
      status={status && (status.plain ? status.text : <Text numberOfLines={stack ? undefined : t.step === 'phone' ? 2 : 3}>{status.text}</Text>)}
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
