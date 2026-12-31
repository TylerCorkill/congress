import { useRef, useState, type ComponentRef } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import type { MemberListItem } from '@congress/api/types';
import { displayName, PAGE_SIZE, partyKey, STATES, stateCode } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { isCurrentMember, useMembersView, type MembersParams } from '@congress/core/views/members';
import { Avatar, Button, ComboBox, Empty, Loading, Pagination, Party, SegmentedControl, TextField } from '@congress/ui';
import { Screen, Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { CongressPicker, DemoBanner, FilterChips, FilterGroup, FilterPanel, FiltersButton, Footer, PageHeader, Panel, RowLink, Sheet, TextLink } from './kit';
import { useSideInsets } from '~/insets';

// /members: useMembersView (@congress/core/views/members) drawn natively, at parity with
// apps/web/components/views/MembersView.tsx: State / Chamber / Party / Serving filters and
// the Congress (a sheet on phones, a rail on tablets), "Go to Bioguide ID", chips, avatars,
// party tags, paging, and the link to the same scope's legislative fingerprint.

type View_ = ReturnType<typeof useMembersView>;

export function MembersScreen({ params }: { params: MembersParams }) {
  const t = useTheme();
  const sides = useSideInsets();
  const v = useMembersView(params);
  const { offset, loading, error, list, page, chips } = v;
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);
  const count = !loading && !error ? (
    <Text token="small" tone="muted" num>
      {list.length.toLocaleString()} members
    </Text>
  ) : undefined;

  const filters = <MemberFilters v={v} onGo={() => setSheet(false)} />;
  const header = (
    <View style={{ gap: 14, marginBottom: 12 }}>
      <DemoBanner />
      <PageHeader
        eyebrow={v.eyebrow}
        title="Members"
        blurb={v.blurb}
        actions={
          <>
            {!t.wide && <FiltersButton ref={filtersButton} count={chips.length} onPress={() => setSheet(true)} />}
            {v.fingerprint && (
              <TextLink href={v.fingerprint.href} token="control" testID="fingerprint-link">
                {v.fingerprint.label}
              </TextLink>
            )}
          </>
        }
      />
      <FilterChips chips={chips} aside={count} />
    </View>
  );

  const listView = (
    <FlatList
      data={loading || error ? [] : page}
      keyExtractor={(m, i) => m.bioguideId ?? `${m.name}-${i}`}
      renderItem={({ item, index }) => <MemberRow m={item} first={index === 0} chamber={v.chamberOf(item)} />}
      contentContainerStyle={{ padding: t.wide ? 0 : 16, paddingBottom: 32 }}
      style={{ flex: 1 }}
      refreshControl={<RefreshControl refreshing={v.refreshing} onRefresh={v.refresh} tintColor={t.colors.accent} colors={[t.colors.accent]} />}
      ListHeaderComponent={t.wide ? undefined : header}
      ListEmptyComponent={
        loading ? (
          <Loading msg="Loading members…" />
        ) : error ? (
          <ErrorBox error={error} />
        ) : (
          <Panel>
            <Empty>No members match these filters.</Empty>
          </Panel>
        )
      }
      ListFooterComponent={
        <View style={{ gap: 16, marginTop: 16 }}>
          {!loading && !error && page.length > 0 && <Pagination offset={offset} size={PAGE_SIZE} total={list.length} hrefFor={v.pageHref} />}
          {v.truncated ? (
            <Text token="small" tone="muted">
              From the first {v.truncated.shown.toLocaleString()} of {v.truncated.total.toLocaleString()} {STATES[v.state]} members congress.gov lists.
            </Text>
          ) : null}
          <Footer />
        </View>
      }
    />
  );

  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'Members' }} />
      {t.wide ? (
        <View style={{ flex: 1, padding: 24, gap: 16 }}>
          {header}
          <View style={{ flex: 1, flexDirection: 'row', gap: 24 }}>
            <ScrollView style={{ width: 300, flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
              {filters}
            </ScrollView>
            <View accessibilityLabel="Results" style={{ flex: 1 }}>
              {listView}
            </View>
          </View>
        </View>
      ) : (
        listView
      )}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        {filters}
      </Sheet>
    </Screen>
  );
}

function MemberFilters({ v, onGo }: { v: View_; onGo: () => void }) {
  return (
    <View style={{ gap: 16 }}>
      <FilterPanel clearHref={v.clearHref}>
        <CongressPicker path="/members" congress={v.congress} />
        <FilterGroup legend="State">
          <ComboBox
            aria-label="State"
            options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
            value={v.state}
            onChange={v.setState}
            placeholder="Choose a state…"
          />
        </FilterGroup>
        <FilterGroup legend="Chamber">
          <SegmentedControl
            aria-label="Chamber"
            options={[
              ['all', 'Both'],
              ['house', 'House'],
              ['senate', 'Senate'],
            ]}
            value={v.chamber || 'all'}
            onChange={v.setChamber}
          />
        </FilterGroup>
        <FilterGroup legend="Party">
          <SegmentedControl
            aria-label="Party"
            options={[
              ['all', 'All'],
              ['D', 'Dem.'],
              ['R', 'Rep.'],
              ['I', 'Ind.'],
            ]}
            value={v.party || 'all'}
            onChange={v.setParty}
          />
        </FilterGroup>
        <FilterGroup legend="Serving">
          <SegmentedControl
            aria-label="Current or former members"
            options={[
              ['current', 'Current'],
              ['former', 'Former'],
              ['all', 'All'],
            ]}
            value={v.status}
            onChange={v.setStatus}
          />
        </FilterGroup>
      </FilterPanel>
      <FilterPanel>
        <TextField
          label="Go to Bioguide ID"
          value={v.bio}
          onChange={v.setBio}
          placeholder="e.g. P000197"
          autoComplete="off"
          onSubmit={() => {
            onGo();
            v.goToBioguide();
          }}
        />
        <View style={{ alignSelf: 'flex-start' }}>
          <Button
            variant="primary"
            onPress={() => {
              onGo();
              v.goToBioguide();
            }}
          >
            Go
          </Button>
        </View>
      </FilterPanel>
    </View>
  );
}

function MemberRow({ m, first, chamber }: { m: MemberListItem; first: boolean; chamber: 'House' | 'Senate' }) {
  const t = useTheme();
  const st = stateCode(m.state);
  const place = `${STATES[st] || m.state || ''}${chamber === 'House' ? (m.district ? ` · District ${m.district}` : ' · At-large') : ''}`;
  const former = !isCurrentMember(m);
  const name = displayName(m.name);
  return (
    <RowLink
      href={memberHref(m.bioguideId)}
      testID="member-row"
      label={[name, m.partyName || partyKey(m.partyName), place, chamber, former ? 'Former member' : ''].filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: t.colors.surface,
        borderColor: t.colors.border,
        borderWidth: StyleSheet.hairlineWidth,
        borderTopWidth: first ? StyleSheet.hairlineWidth : 0,
        borderTopLeftRadius: first ? t.radii.card : 0,
        borderTopRightRadius: first ? t.radii.card : 0,
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <Avatar url={m.depiction?.imageUrl} name={m.name} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text token="bodyLg" family="serif" weight={600}>
          {name}
        </Text>
        {former ? (
          <Text token="small" tone="muted">
            Former member
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Party style={{ alignSelf: 'center' }} party={m.partyName}>{m.partyName || partyKey(m.partyName)}</Party>
          <Text token="control" tone="muted">
            {place}
          </Text>
        </View>
      </View>
      <Text token="control" weight={600}>
        {chamber}
      </Text>
    </RowLink>
  );
}
