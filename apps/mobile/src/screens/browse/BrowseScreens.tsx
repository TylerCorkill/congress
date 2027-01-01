import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native';
import { Stack } from 'expo-router';
import { HUB, HUB_PAGE, useCollectionView, useHubCounts } from '@congress/core/browse/collection';
import type { CollectionKey } from '@congress/core/browse/keys';
import { congressesSince, congressFirstYear, currentCongress, lc, ordinal } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { sectionOfCollection } from '@congress/core/sections';
import { Button, CountList, Empty, Frame, LoadingRows, Notice, Pager, PageTitle, RadioGroup, RecordRow, SearchField, Select, Tab, TabList, Tabs } from '@congress/ui';
import { MIN_TOUCH, Screen, StackRows, Text, useTheme } from '@congress/ui/native';
import { useAnnounce } from '~/announce';
import { hideChartTip } from '~/charts';
import { openExternal } from '~/components/common';
import { useKeepRow, VIEWABLE } from '../keepRow';
import { DemoBanner, FilterPanel, FiltersButton, Footer, NothingYet, Sheet, STACK_FROM, useOpen } from '../kit';
import { layoutItems, type LayoutItem } from './layouts';
import { COLLECTION_VIZ } from './viz';
import { useSideInsets } from '~/insets';

// /browse (the "All collections" hub) and /browse/{key} (one collection's list), the
// native counterparts of apps/web/components/browse/BrowseViews.tsx over the same
// @congress/core/browse view-models.

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** A hub link's test id: its collection key, else its title as a slug ("bills-and-resolutions"). */
const hubKey = (href: string, title: string) => (href.startsWith('/browse/') ? href.slice(8) : slug(title));

/** "All collections": a frame for each section, its lists with their counts. */
export function HubScreen() {
  const t = useTheme();
  const sides = useSideInsets();
  const counts = useHubCounts();
  const { fontScale } = useWindowDimensions();
  // One across on a phone and with large text, two on a tablet, three from the desktop width.
  const across = fontScale >= STACK_FROM || t.step === 'phone' ? 1 : t.step === 'tablet' ? 2 : 3;
  const gutter = { phone: 16, tablet: 32, desktop: 40 }[t.step];
  const gap = across === 3 ? 32 : 28;
  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: HUB_PAGE.title }} />
      <ScrollView testID="hub" contentContainerStyle={{ width: '100%', maxWidth: 1200, alignSelf: 'center', padding: gutter, paddingBottom: t.spacing.section * 2, gap: { phone: 46, tablet: 52, desktop: 60 }[t.step] }}>
        <PageTitle title={HUB_PAGE.title} intro={HUB_PAGE.intro} />
        <View style={{ gap }}>
          {Array.from({ length: Math.ceil(HUB.length / across) }, (_, row) => (
            // Side by side, each frame keeps its own height.
            <View key={row} testID="hub-row" style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
              {HUB.slice(row * across, (row + 1) * across).map((s) => (
                <View key={s.key} style={{ flex: 1, minWidth: 0 }}>
                  <Frame title={s.name}>
                    <Text tone="muted" style={{ textAlign: 'center', paddingBottom: 16 }}>
                      {s.blurb}
                    </Text>
                    <CountList counts={s.links.map((l) => ({ label: l.title, href: l.href, value: counts.get(l.href), testID: `collection-${hubKey(l.href, l.title)}` }))} />
                  </Frame>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

/** The section's list tabs (the web's SectionTabs), the current one marked. */
function SectionTabs({ colKey }: { colKey: CollectionKey }) {
  const open = useOpen();
  const section = sectionOfCollection(colKey);
  if (!section || section.tabs.length < 2) return null;
  return (
    <Tabs selectedKey={colKey} onSelectionChange={(k) => open(section.tabs.find((x) => (x.collection ?? x.href) === k)!.href)}>
      <TabList aria-label={`${section.name} lists`}>
        {section.tabs.map((x) => (
          <Tab key={x.href} id={x.collection ?? x.href}>
            {x.label}
          </Tab>
        ))}
      </TabList>
    </Tabs>
  );
}

// One collection's list, saying what the web page says (CollectionView): its name and a
// sentence, the charts (behind a button on a phone), "Filter this page" with the other
// filters in a sheet, the count line, the record rows, the pager and the way to the list
// on congress.gov. The list stays virtualized: everything above the rows is its header.
export function CollectionScreen({ colKey, params }: { colKey: CollectionKey; params: Record<string, string> }) {
  const t = useTheme();
  const sides = useSideInsets();
  const navigator = useNavigator();
  const v = useCollectionView(colKey, params);
  const { col, congress, sub, q, subset, stale, offset } = v;
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);
  const [chartsOpen, setChartsOpen] = useState(false);
  const [pulled, setPulled] = useState(false);
  const Viz = COLLECTION_VIZ[colKey];
  const loading = (q.loading && !(stale && v.records.length)) || v.awaitingDetails;
  const { fontScale } = useWindowDimensions();
  const stack = fontScale >= STACK_FROM;
  const across = t.step !== 'phone' && !stack;
  // A collection with a layout of its own, else a row for each record.
  const layout = layoutItems(colKey, v, across, t.colors.text);
  const rows: LayoutItem[] =
    q.error || loading
      ? []
      : (layout ?? v.records.map(({ key, ...record }) => ({ key, ids: [key], render: (dim) => <RecordRow {...record} style={dim} /> })));
  // The line under the last row: the plain list's and the meetings', not under cells.
  const ruled = rows.length > 0 && (!layout || !!v.days);
  const nav = { scroll: false } as const;
  const congresses = col.minCongress ? congressesSince(col.minCongress) : [];
  const active = [!!sub, !!congress && congress !== currentCongress()].filter(Boolean).length;

  // Paging changes this screen's params in place (src/navigation.tsx): start the new page at the top.
  const listRef = useRef<FlatList<LayoutItem>>(null);
  useEffect(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), [offset]);
  useAnnounce(v.countLine);
  const keep = useKeepRow(listRef, rows.length, rows.map((r) => r.ids));

  const gutter = t.step === 'phone' ? 16 : t.step === 'tablet' ? 32 : 40;

  const header = (
    <View style={{ gap: 16, paddingBottom: 12 }} onLayout={keep.onHeaderLayout}>
      <DemoBanner />
      <SectionTabs colKey={colKey} />
      <PageTitle title={col.title} intro={col.blurb} />
      {v.clamped && (
        <Notice>
          congress.gov has {lc(col.title)} from the {ordinal(col.minCongress!)} Congress on, so this shows the {ordinal(congress)}.
        </Notice>
      )}
      {Viz && v.items.length > 0 && (
        <View style={{ gap: 16 }}>
          {!t.wide && (
            <Button onPress={() => setChartsOpen((o) => !o)} aria-expanded={chartsOpen}>
              {chartsOpen ? 'Hide charts' : 'Show charts'}
            </Button>
          )}
          {(t.wide || chartsOpen) && <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} offset={v.offset} total={v.total} items={v.items} details={v.pageDetails} showItems={v.showItems} clearSignal={v.clearSignal} />}
        </View>
      )}
      {col.heading ? (
        <Text token="section" family="serif" accessibilityRole="header">
          {col.heading}
        </Text>
      ) : null}
      <View style={across ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 24 } : { gap: 16 }}>
        <View style={across && { width: 300 }}>
          <SearchField label={col.filterLabel || 'Filter this page'} value={v.filter} onChange={v.setFilter} autoComplete="off" />
        </View>
        {(col.sub || congresses.length > 1) && (
          <View style={{ flexDirection: 'row' }}>
            <FiltersButton ref={filtersButton} count={active} onPress={() => setSheet(true)} />
          </View>
        )}
      </View>
      {/* Always here, so that TalkBack hears the line change; out of the flow while there is
          nothing to say (a list read whole has no count). */}
      <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 24, rowGap: 4 }, { position: v.countLine || subset ? 'relative' : 'absolute' }]}>
        <View accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
          {v.countLine ? (
            <Text tone="muted" num>
              {v.countLine}
            </Text>
          ) : null}
        </View>
        {subset && (
          <Button variant="quiet" onPress={v.clearSubset}>
            Show this page instead
          </Button>
        )}
      </View>
      {q.error ? (
        <Notice tone="danger" action={<Button onPress={v.refresh}>Try again</Button>}>
          {q.error.message}
        </Notice>
      ) : loading ? (
        <LoadingRows rows={6} label={`Loading ${lc(col.title)}`} />
      ) : null}
    </View>
  );

  const list = (
    <FlatList
      ref={listRef}
      testID="collection-list"
      data={rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) => item.render(stale && { opacity: 0.6 })}
      style={{ flex: 1 }}
      contentContainerStyle={{ width: '100%', maxWidth: 1200, alignSelf: 'center', padding: gutter, paddingBottom: 32 }}
      onScrollBeginDrag={() => {
        hideChartTip();
        keep.onScrollBeginDrag();
      }}
      onScroll={keep.onScroll}
      onContentSizeChange={keep.onContentSizeChange}
      scrollEventThrottle={100}
      onViewableItemsChanged={keep.onViewableItemsChanged}
      viewabilityConfig={VIEWABLE}
      onScrollToIndexFailed={keep.onScrollToIndexFailed}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={pulled && !!q.refreshing}
          onRefresh={() => {
            setPulled(true);
            v.refresh();
          }}
          tintColor={t.colors.accent}
          colors={[t.colors.accent]}
        />
      }
      ListHeaderComponent={header}
      ListEmptyComponent={
        !q.error && !loading && !stale && !v.filter.trim() ? (
          v.previous ? (
            <NothingYet words={v.empty} previous={v.previous} />
          ) : (
            <Empty>{v.empty}</Empty>
          )
        ) : undefined
      }
      ListFooterComponent={
        <View style={{ gap: 16, paddingTop: 16, borderTopWidth: ruled ? 1 : 0, borderTopColor: t.colors.border }}>
          {!q.error && !loading && v.more && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button variant="primary" onPress={v.more.show}>
                {v.more.label}
              </Button>
            </View>
          )}
          {!q.error && v.paged && <Pager offset={v.offset} size={v.size} total={v.listTotal} hrefFor={v.pageHref} />}
          {col.note ? (
            <Text token="small" tone="muted">
              {col.note}
            </Text>
          ) : null}
          <Pressable accessibilityRole="link" accessibilityHint="Opens outside the app" onPress={() => openExternal(col.site || 'https://www.congress.gov/')} style={{ minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }}>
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
      <Stack.Screen options={{ title: col.title }} />
      <StackRows value={stack}>{list}</StackRows>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        <FilterPanel clearHref={active ? `/browse/${colKey}` : undefined} onClear={() => v.setFilter('')}>
          {col.sub &&
            (col.sub.options.length <= 4 ? (
              <RadioGroup label={col.sub.name} options={col.sub.options} value={sub} onChange={(k) => v.pickSub(k, nav)} />
            ) : (
              <Select label={col.sub.name} options={col.sub.options.map(([id, label]) => ({ id, label }))} value={sub} onChange={(k) => v.pickSub(k, nav)} />
            ))}
          {congresses.length > 1 && (
            <Select
              label="Congress"
              options={congresses.map((c) => ({ id: String(c), label: `${ordinal(c)} (${congressFirstYear(c)}–${congressFirstYear(c) + 2})` }))}
              value={String(congress)}
              onChange={(c) => navigator.push(v.hrefWith({ congress: Number(c) === currentCongress() ? '' : c, offset: '' }), nav)}
            />
          )}
        </FilterPanel>
      </Sheet>
    </Screen>
  );
}
