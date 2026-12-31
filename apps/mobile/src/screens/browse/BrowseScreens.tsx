import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import { HUB, useCollectionView } from '@congress/core/browse/collection';
import { listRows } from '@congress/core/browse/rows';
import { congressesSince, congressFirstYear, currentCongress, lc, ordinal } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { sectionOfCollection } from '@congress/core/sections';
import { useDemoKey } from '@congress/core/store';
import { Button, Empty, Loading, Notice, Pagination, SearchField, SegmentedControl, Select } from '@congress/ui';
import { Screen, Text, useTheme } from '@congress/ui/native';
import { ErrorBox, openExternal } from '~/components/common';
import { PreviousLink } from '../kit';
import { Eyebrow, Panel, useGo } from './kit';
import { RowView } from './rows';
import { COLLECTION_VIZ } from './viz';
import { useSideInsets } from '~/insets';

// /browse (the "All collections" hub) and /browse/{key} (one collection's list), the
// native counterparts of apps/web/components/browse/BrowseViews.tsx over the same
// @congress/core/browse view-models.

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** A hub link's test id: its collection key, else its title as a slug ("bills-and-resolutions"). */
const hubKey = (href: string, title: string) => (href.startsWith('/browse/') ? href.slice(8) : slug(title));

export function HubScreen() {
  const t = useTheme();
  const sides = useSideInsets();
  const go = useGo();
  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'All collections' }} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.card, gap: t.spacing.card, paddingBottom: t.spacing.section * 2 }}>
        <View style={{ gap: 6 }}>
          <Eyebrow>Browse</Eyebrow>
          <Text token={t.wide ? 'displaySm' : 'title'} family="serif" accessibilityRole="header">
            All collections
          </Text>
          <Text tone="muted">Every congress.gov collection this app reads, by section.</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.card }}>
          {HUB.map((s) => (
            <Panel key={s.key} padded={false} style={{ flexGrow: 1, flexBasis: t.wide ? 320 : '100%' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: t.spacing.group, paddingTop: 16, paddingBottom: 8 }}>
                <Text token="label" tone="gold" num>
                  {s.n}
                </Text>
                <Text token="title" family="serif" accessibilityRole="header">
                  {s.name}
                </Text>
              </View>
              {s.links.map((l) => (
                <Pressable
                  key={l.href}
                  testID={`collection-${hubKey(l.href, l.title)}`}
                  accessibilityRole="link"
                  accessibilityLabel={`${l.title}. ${l.blurb}`}
                  onPress={() => go(l.href)}
                  style={({ pressed }) => ({ borderTopWidth: 1, borderColor: t.colors.border, paddingHorizontal: t.spacing.group, paddingVertical: 12, gap: 2, backgroundColor: pressed ? t.colors.surface2 : 'transparent' })}
                >
                  <Text weight={600} tone="accent">
                    {l.title}
                  </Text>
                  <Text token="small" tone="muted">
                    {l.blurb}
                  </Text>
                </Pressable>
              ))}
            </Panel>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

/** The section's list tabs (the web's SectionTabs), the current one marked. */
function SectionTabs({ colKey }: { colKey: string }) {
  const t = useTheme();
  const go = useGo();
  const section = sectionOfCollection(colKey);
  if (!section || section.tabs.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={`${section.name} lists`} contentContainerStyle={{ gap: 6 }}>
      {section.tabs.map((x) => {
        const on = x.collection === colKey;
        return (
          <Pressable
            key={x.href}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => !on && go(x.href)}
            style={({ pressed }) => ({
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 12,
              borderRadius: t.radii.control,
              borderWidth: 1,
              borderColor: on ? t.colors.accent : t.colors.border,
              backgroundColor: on ? t.colors.accentSoft : pressed ? t.colors.surface2 : t.colors.surface,
            })}
          >
            <Text token="control" weight={on ? 600 : 400} tone={on ? 'accent' : 'text'}>
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const ALL = '_all';

export function CollectionScreen({ colKey, params }: { colKey: string; params: Record<string, string> }) {
  const t = useTheme();
  const sides = useSideInsets();
  const demoKey = useDemoKey();
  const navigator = useNavigator();
  const v = useCollectionView(colKey, params);
  const { col, congress, sub, q, subset } = v;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [chartsOpen, setChartsOpen] = useState(false);
  const [pulled, setPulled] = useState(false);
  const Viz = COLLECTION_VIZ[colKey];
  const rows = q.data ? listRows(v.shownItems, col, v.details, demoKey, v.filter) : [];
  const nav = { scroll: false } as const;
  const congresses = col.minCongress ? congressesSince(col.minCongress) : [];
  const subLabel = col.sub?.options.find(([id]) => id === sub)?.[1];

  const filters = (
    <View style={{ gap: 14 }}>
      {col.sub &&
        (v.segmented ? (
          <View style={{ gap: 4 }}>
            <Text token="label" tone="muted" caps hidden>
              {col.sub.name}
            </Text>
            <SegmentedControl
              aria-label={col.sub.name}
              options={col.sub.options.map(([id, l]) => [id || ALL, l] as [string, string])}
              value={sub || ALL}
              onChange={(k) => v.pickSub(k === ALL ? '' : k, nav)}
            />
          </View>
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
      <SearchField label="Filter this page" value={v.filter} onChange={v.setFilter} placeholder="Search this page…" autoComplete="off" />
      <Pressable accessibilityRole="link" accessibilityHint="Opens outside the app" onPress={() => openExternal(col.site || 'https://www.congress.gov/')} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text token="control" weight={500} tone="accent">
          {'congress.gov \u2197\uFE0E'}
        </Text>
      </Pressable>
    </View>
  );

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <SectionTabs colKey={colKey} />
      <View style={{ gap: 6 }}>
        {v.eyebrow ? <Eyebrow>{v.eyebrow}</Eyebrow> : null}
        <Text token={t.wide ? 'displaySm' : 'title'} family="serif" accessibilityRole="header">
          {col.title}
        </Text>
        <Text tone="muted">{col.blurb}</Text>
      </View>
      {!t.wide && (
        <>
          <Button onPress={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} accessibilityHint="Shows the filters for this list">
            {`${filtersOpen ? 'Hide filters' : 'Filters'}${subLabel && sub ? ` · ${subLabel}` : ''}${v.filter ? ' · filtered' : ''}`}
          </Button>
          {filtersOpen && <Panel>{filters}</Panel>}
        </>
      )}
      {v.clamped && (
        <Notice>
          congress.gov has {lc(col.title)} from the {ordinal(col.minCongress!)} Congress on, so this shows the {ordinal(congress)}.
        </Notice>
      )}
      {Viz && v.items.length > 0 && (
        <>
          {!t.wide && (
            <Button onPress={() => setChartsOpen((o) => !o)} aria-expanded={chartsOpen}>
              {chartsOpen ? 'Hide charts' : 'Show charts'}
            </Button>
          )}
          {(t.wide || chartsOpen) && (
            <View style={{ gap: 16 }}>
              <Viz key={`${congress}-${sub}`} congress={congress} sub={sub} total={v.total} items={v.items} details={v.pageDetails} showItems={v.showItems} clearSignal={v.clearSignal} />
            </View>
          )}
        </>
      )}
      {subset && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderRadius: t.radii.card, backgroundColor: t.colors.accentSoft }}>
          <Text token="control" style={{ flex: 1, minWidth: 160 }}>
            {subset.note}
          </Text>
          <Button onPress={v.clearSubset}>Show this page instead</Button>
        </View>
      )}
    </View>
  );

  const list = (
    <FlatList
      data={rows}
      keyExtractor={(x) => x.k}
      renderItem={({ item, index }) => (
        <View style={{ backgroundColor: t.colors.surface, borderColor: t.colors.border, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: index === 0 ? 1 : 0, borderBottomWidth: index === rows.length - 1 ? 1 : 0, borderTopLeftRadius: index === 0 ? t.radii.card : 0, borderTopRightRadius: index === 0 ? t.radii.card : 0, borderBottomLeftRadius: index === rows.length - 1 ? t.radii.card : 0, borderBottomRightRadius: index === rows.length - 1 ? t.radii.card : 0, overflow: 'hidden' }}>
          <RowView r={item.r} pending={item.pending} first={index === 0} />
        </View>
      )}
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: t.spacing.card, paddingBottom: t.spacing.section * 2 }}
      refreshControl={
        <RefreshControl
          refreshing={pulled && !!q.refreshing}
          onRefresh={() => {
            setPulled(true);
            v.refresh();
          }}
          tintColor={t.colors.accent}
        />
      }
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Panel>
          {q.loading ? <Loading msg={`Loading ${lc(col.title)}…`} /> : q.error ? <ErrorBox error={q.error} /> : <Empty>{v.shownItems.length ? 'Nothing on this page matches.' : v.empty}</Empty>}
          {v.previous ? <PreviousLink to={v.previous} /> : null}
        </Panel>
      }
      ListFooterComponent={
        <View style={{ gap: 12, paddingTop: 8 }}>
          {v.paged && !q.loading && !q.error && <Pagination offset={v.offset} size={v.size} total={v.total} hrefFor={v.pageHref} style={{ paddingHorizontal: 0 }} />}
          {col.note ? (
            <Text token="small" tone="muted">
              {col.note}
            </Text>
          ) : null}
        </View>
      }
    />
  );

  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: col.title }} />
      {t.wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView style={{ width: 300, flexGrow: 0, borderRightWidth: 1, borderColor: t.colors.border }} contentContainerStyle={{ padding: t.spacing.card, gap: 12 }}>
            <Text token="label" tone="muted" caps accessibilityRole="header">
              Filters
            </Text>
            {filters}
          </ScrollView>
          {list}
        </View>
      ) : (
        list
      )}
    </Screen>
  );
}
