import { createRef, memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { MemberListItem } from '@congress/api/types';
import type { StateTileData } from '@congress/core/charts/fingerprint';
import { toError } from '@congress/core/fetching';
import { currentCongress, displayName, PARTY_NAME, partyKey, STATES, stateCode } from '@congress/core/format';
import { NO_MATCH, splitColumns } from '@congress/core/memberList';
import { NavigatorProvider, useNavigator, type Navigator } from '@congress/core/nav';
import { memberHref } from '@congress/core/routes';
import { memberSeat, memberTag } from '@congress/core/views/memberWords';
import { isCurrentMember, useMembersView, type MembersParams } from '@congress/core/views/members';
import { Button, ComboBox, Empty, ErrorBox, Frame, Loading, Pager, PartySplit, RecordSection, SearchField, SegmentedControl, StateTileMap, TextField } from '@congress/ui';
import { useAnnounce } from '~/announce';
import { Text, useLargeText, useTheme, keepTags } from '@congress/ui/native';
import { CongressPicker, FilterChips, FilterGroup, FilterPanel, FiltersButton, PageHeader, PreviousLink, RowLink, ScreenScroll, Sheet, TextLink, useKeepPlace, useScrollTo } from './kit';

// /members: useMembersView (@congress/core/views/members) as the web page says it (the words
// are views/memberWords): the intro and fingerprint link, the state map, the party counts,
// the name search, Filters (a sheet) with its chips, and 50 names a page in one column on a
// phone, two on a tablet, read down. Picking a state, typing and paging change this screen's
// params in place (src/navigation.tsx).

type View_ = ReturnType<typeof useMembersView>;

export function MembersScreen({ params }: { params: MembersParams }) {
  const v = useMembersView(params);
  const { loading, error, list, page, chips } = v;
  // A search typed just before another page opened is put in the address on the way back.
  const { resendSearch } = v;
  useFocusEffect(useCallback(() => resendSearch(), [resendSearch]));
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);
  const ready = !loading && !error;
  // The result line, or that nothing matched: read out when a filter changes it.
  const result = !ready ? '' : list.length ? v.countText : (v.notYet?.words ?? NO_MATCH);
  useAnnounce(result);

  // The map is drawn again only when a count or the chosen state changes, so its tiles carry
  // state codes and the address is made at the tap, with the filters and search of then.
  const nav = useNavigator();
  const href = useRef(v.href);
  useEffect(() => {
    href.current = v.href;
  });
  const mapNav = useMemo<Navigator>(() => ({ replace: nav.replace, push: (state, opts) => nav.push(href.current({ state }), opts) }), [nav]);

  return (
    <ScreenScroll testID="members-screen" title="Members" share={false} onRefresh={v.refresh} refreshing={v.refreshing}>
      <PageHeader
        title="Members"
        blurb={ready ? v.intro || undefined : undefined}
        actions={
          v.fingerprint && (
            <TextLink href={v.fingerprint.href} token="small" testID="fingerprint-link">
              {v.fingerprint.label}
            </TextLink>
          )
        }
      />
      {error ? (
        <ErrorBox action={<Button onPress={v.refresh}>Try again</Button>}>{toError(error).message}</ErrorBox>
      ) : (
        <RecordSection title="By state">
          <NavigatorProvider navigator={mapNav}>
            <StateMap tiles={v.tiles} />
          </NavigatorProvider>
        </RecordSection>
      )}
      {ready && list.length > 0 && (
        <Frame title="By party">
          <PartySplit counts={v.partyCounts} />
        </Frame>
      )}
      <ListSection offset={v.offset}>
        <SearchField label="Name or state" value={v.search} onChange={v.setSearch} />
        <View style={{ flexDirection: 'row' }}>
          <FiltersButton ref={filtersButton} count={chips.length + (v.congress === currentCongress() ? 0 : 1)} onPress={() => setSheet(true)} />
        </View>
        <FilterChips chips={chips} />
        {/* Android reads this region when it changes. */}
        <View accessibilityLiveRegion="polite" testID="member-result">
          {ready && !list.length ? <Empty>{result}</Empty> : null}
          {ready && v.notYet ? <PreviousLink to={v.notYet.previous} /> : null}
          {ready && list.length && v.countText ? (
            <Text token="small" tone="muted" num>
              {v.countText}
            </Text>
          ) : null}
        </View>
        {error ? null : loading ? (
          <Loading msg="Loading members…" />
        ) : !list.length ? null : (
          <>
            <Names members={page} chamberOf={v.chamberOf} />
            <Pager offset={v.offset} size={v.pageSize} total={list.length} hrefFor={v.pageHref} />
          </>
        )}
      </ListSection>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        <MemberFilters v={v} onGo={() => setSheet(false)} />
      </Sheet>
    </ScreenScroll>
  );
}

const drawn = (tiles: StateTileData[]) => tiles.map((s) => `${s.code}:${s.value}:${s.current}`).join();

const StateMap = memo(
  function StateMap({ tiles }: { tiles: StateTileData[] }) {
    return <StateTileMap tiles={tiles.map((s) => ({ ...s, href: s.code }))} routerOptions={{ scroll: false }} aria-label="Members by state" />;
  },
  (a, b) => drawn(a.tiles) === drawn(b.tiles),
);

// "Every member". A new page starts at the top of it, not where the last one ended.
function ListSection({ offset, children }: { offset: number; children: ReactNode }) {
  const t = useTheme();
  const scrollTo = useScrollTo();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const shown = useRef(offset);
  useEffect(() => {
    if (shown.current === offset) return;
    shown.current = offset;
    scrollTo(ref);
  }, [offset, scrollTo]);
  return (
    <View ref={ref}>
      <RecordSection title="Every member">
        <View style={{ gap: t.spacing.unit * 3 }}>{children}</View>
      </RecordSection>
    </View>
  );
}

function Names({ members, chamberOf }: { members: MemberListItem[]; chamberOf: View_['chamberOf'] }) {
  const t = useTheme();
  const large = useLargeText();
  const columns = splitColumns(members, t.step === 'phone' || large ? 1 : 2);
  // A rotation goes back to the name on screen, whichever column it is in by then.
  const refs = useMemo(() => Array.from({ length: members.length }, () => createRef<ComponentRef<typeof View>>()), [members.length]);
  useKeepPlace(refs);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.unit * 6 }}>
      {columns.map((column, i) => (
        <View key={i} testID="member-column" style={{ flex: 1 }}>
          {column.map((m, row) => (
            <View key={m.bioguideId ?? `${m.name}-${row}`} ref={refs[columns.slice(0, i).flat().length + row]} collapsable={false}>
              <MemberRow m={m} chamber={chamberOf(m)} />
            </View>
          ))}
        </View>
      ))}
    </View>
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

function MemberRow({ m, chamber }: { m: MemberListItem; chamber: 'House' | 'Senate' }) {
  const t = useTheme();
  const name = displayName(m.name);
  const code = stateCode(m.state);
  const party = partyKey(m.partyName);
  const seat = memberSeat(m, chamber, !isCurrentMember(m));
  return (
    <RowLink
      href={memberHref(m.bioguideId)}
      testID="member-row"
      label={[name, m.partyName || PARTY_NAME[party], STATES[code] || m.state, seat].filter(Boolean).join(', ')}
      style={{ borderBottomColor: t.colors.border, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: t.spacing.unit * 3 }}
    >
      <Text token="item" family="serif">
        {name}{' '}
        <Text token="small" weight={700} tone={party === 'D' ? 'dem' : party === 'R' ? 'rep' : 'ind'}>
          {keepTags(memberTag(m))}
        </Text>
      </Text>
      <Text token="small" tone="muted">
        {seat}
      </Text>
    </RowLink>
  );
}
