import { useMemo } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { CHAMBER_COLOR, partyLinePoints, voteMarginBars } from '@congress/core/charts/browse';
import { currentCongress, day, legLabel } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { voteHref, votesHref } from '@congress/core/routes';
import { useVotesView, type PartyLinePoint, type VotesParams } from '@congress/core/views/votes';
import { measureHref, voteKey, type VoteRow } from '@congress/core/votes';
import { Button, Empty, Loading, Notice, Pagination, SegmentedControl, Select } from '@congress/ui';
import { Screen, Text, useTheme } from '@congress/ui/native';
import { hideChartTip, MarginBars, PartyMap } from '~/charts';
import { ChartCard, CongressPicker, DemoBanner, Footer, KeyRequired, LegendItems, PageHeader, Panel, PanelHead, RowLink, TextLink } from './kit';
import { ResultPill } from './votes/parts';
import { useSideInsets } from '~/insets';

// /votes: House and Senate roll calls of one session side by side. useVotesView
// (@congress/core/views/votes) drawn natively, at parity with
// apps/web/components/views/VotesView.tsx: the chamber (the web's section tabs), Congress,
// session, result and sort as route params, the margin chart, the party-line map, the
// table (a card per roll call on phones) and paging.

export function VotesScreen(props: VotesParams) {
  const t = useTheme();
  const sides = useSideInsets();
  const nav = useNavigator();
  const v = useVotesView(props);
  const { sort, offset, demoKey, loading, errors, page, houseTotal, houseLoaded } = v;

  const header = (
    <View style={{ gap: 16, marginBottom: 12 }}>
      <DemoBanner />
      <PageHeader eyebrow={v.eyebrow} title="Roll-call votes" />
      <View style={{ gap: 12 }}>
        <SegmentedControl
          aria-label="Chamber"
          options={[
            ['all', 'All roll calls'],
            ['house', 'House'],
            ['senate', 'Senate'],
          ]}
          value={v.chamber || 'all'}
          onChange={(c) => nav.push(votesHref({ chamber: c === 'all' ? '' : c, congress: v.congress === currentCongress() ? '' : v.congress }), { scroll: false })}
        />
        <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 12 }}>
          <View style={{ flex: t.wide ? 1 : undefined }}>
            <CongressPicker path="/votes" congress={v.congress} />
          </View>
          <View style={{ flex: t.wide ? 1 : undefined, gap: 4 }}>
            <Text token="label" tone="muted" caps>
              Session
            </Text>
            <SegmentedControl
              aria-label="Session"
              options={[
                ['1', '1st session'],
                ['2', '2nd session'],
              ]}
              value={String(v.session) as '1' | '2'}
              onChange={v.setSession}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Select
              label="Result"
              options={[
                { id: '', label: 'Any result' },
                { id: 'passed', label: 'Passed or agreed to' },
                { id: 'failed', label: 'Failed or rejected' },
              ]}
              value={v.result}
              onChange={v.setResult}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Select
              label="Sort"
              options={[
                { id: '', label: 'Newest first' },
                { id: 'margin', label: 'Closest margin' },
              ]}
              value={sort}
              onChange={v.setSort}
            />
          </View>
        </View>
      </View>
      {errors.map((e) => (
        <Notice key={e} tone="danger">
          {e}
        </Notice>
      ))}
      {!loading && (
        <>
          <MarginCard known={v.marginRows} chambers={v.chambers} houseMissing={houseTotal - houseLoaded} demoKey={demoKey} wantAll={v.wantAll} onLoadAll={v.loadAllHouse} onSelect={v.open} />
          <PartyLineCard points={v.points} total={v.rows.length} mapAll={v.mapAll} mapping={v.mapping} demoKey={demoKey} onMapAll={v.mapEveryVote} onSelect={v.openHref} />
          {sort === 'margin' && (demoKey ? houseTotal > 0 : houseLoaded < houseTotal) ? (
            <Text token="small" tone="muted">
              {demoKey
                ? 'House margins need each vote’s detail, which the demo key can’t afford: House roll calls sort last.'
                : `Loading House tallies to sort by margin: ${houseLoaded.toLocaleString()} of ${houseTotal.toLocaleString()}.`}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );

  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title: 'Votes' }} />
      <FlatList
        data={loading ? [] : page}
        keyExtractor={voteKey}
        renderItem={({ item, index }) => (v.pendingHouse(item) ? <PendingRow r={item} first={index === 0} /> : <VoteLine r={item} first={index === 0} demoKey={demoKey} />)}
        contentContainerStyle={{ padding: t.wide ? 24 : 16, paddingBottom: 32 }}
        onScrollBeginDrag={() => hideChartTip()}
        refreshControl={<RefreshControl refreshing={v.refreshing} onRefresh={v.refresh} tintColor={t.colors.accent} colors={[t.colors.accent]} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <Loading msg="Loading roll calls…" />
          ) : (
            <Panel>
              <Empty>{errors.length ? 'No roll calls loaded.' : 'No roll calls match.'}</Empty>
            </Panel>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 16, marginTop: 16 }}>
            {!loading && page.length > 0 && <Pagination offset={offset} size={v.pageSize} total={v.sorted.length} hrefFor={v.pageHref} />}
            <Text token="small" tone="muted">
              House rows come from the congress.gov house-vote endpoints (from the 118th Congress on); Senate rows from senate.gov roll-call XML. Both map to one RollCall shape, so the table and charts treat them alike.
            </Text>
            <Footer />
          </View>
        }
      />
    </Screen>
  );
}

// ---------- rows ----------

function rowBox(t: ReturnType<typeof useTheme>, first: boolean) {
  return {
    backgroundColor: t.colors.surface,
    borderColor: t.colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: first ? StyleSheet.hairlineWidth : 0,
    borderTopLeftRadius: first ? t.radii.card : 0,
    borderTopRightRadius: first ? t.radii.card : 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
  };
}

function PendingRow({ r, first }: { r: VoteRow; first: boolean }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`House roll call ${r.roll}, loading details`} style={rowBox(t, first)} testID="vote-row">
      <Text weight={700} tone="accent" num>
        House {r.roll}
      </Text>
      <View style={{ height: 12, width: '70%', borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }} />
      <View style={{ height: 10, width: '45%', borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }} />
      <Text token="small" tone="muted">
        Loading details · 6 at a time
      </Text>
    </View>
  );
}

function VoteLine({ r, first, demoKey }: { r: VoteRow; first: boolean; demoKey: boolean }) {
  const t = useTheme();
  const href = measureHref(r);
  const label = r.leg ? legLabel(r.leg[0], r.leg[1]) : r.issue;
  const measure = label && (r.title ? `${label} · ${r.title}` : label);
  const known = r.yes != null && r.no != null;
  const total = (r.yes || 0) + (r.no || 0) || 1;
  const question = r.question || (r.kind ? `${r.kind} vote` : 'Roll-call vote');
  const a11y = [`${r.chamber} roll call ${r.roll}`, day(r.date), question, measure, r.result, known ? `${r.yes} yea, ${r.no} nay` : ''].filter(Boolean).join('. ');
  return (
    <RowLink href={voteHref(r.chamber, r.congress, r.session, r.roll)} label={a11y} testID="vote-row" style={rowBox(t, first)}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 }}>
        <Text token="control" tone="muted" num>
          {day(r.date)}
        </Text>
        <Text token="control" weight={600}>
          {r.chamber}
        </Text>
        <Text token="control" weight={700} tone="accent" num>
          {r.roll}
        </Text>
        <View style={{ marginLeft: 'auto' }}>
          <ResultPill result={r.result} />
        </View>
      </View>
      <Text token="control" tone={r.question ? 'text' : 'muted'}>
        {question}
      </Text>
      {measure ? (
        href ? (
          <TextLink href={href} token="small" weight={400}>
            {measure}
          </TextLink>
        ) : (
          <Text token="small" tone="muted">
            {measure}
          </Text>
        )
      ) : null}
      {known ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text token="small" num>
            <Text token="small" weight={700} tone="yes">
              {r.yes}
            </Text>
            {' – '}
            <Text token="small" weight={700} tone="no">
              {r.no}
            </Text>
          </Text>
          <View style={{ flexDirection: 'row', height: 6, width: 140, borderRadius: 3, overflow: 'hidden', backgroundColor: t.colors.surface2 }}>
            <View style={{ width: `${((r.yes || 0) / total) * 100}%`, backgroundColor: t.colors.yes }} />
            <View style={{ width: `${((r.no || 0) / total) * 100}%`, backgroundColor: t.colors.no }} />
          </View>
        </View>
      ) : (
        <Text token="small" tone="muted" accessibilityLabel={demoKey ? 'House tallies need an API key' : 'No tally'}>
          –
        </Text>
      )}
    </RowLink>
  );
}

// ---------- charts ----------

function MarginCard({
  known,
  chambers,
  houseMissing,
  demoKey,
  wantAll,
  onLoadAll,
  onSelect,
}: {
  known: VoteRow[];
  chambers: Set<VoteRow['chamber']>;
  houseMissing: number;
  demoKey: boolean;
  wantAll: boolean;
  onLoadAll: () => void;
  onSelect: (r: VoteRow) => void;
}) {
  const bars = useMemo(() => voteMarginBars(known), [known]);
  return (
    <ChartCard
      title="Margin of each vote"
      blurb="Yes minus No, by date. Tap a bar for the question, then open it."
      legend={<LegendItems items={(['Senate', 'House'] as const).filter((c) => chambers.has(c)).map((c) => ({ label: c, color: CHAMBER_COLOR[c], shape: 'square' as const }))} />}
      hideable
    >
      {bars.length ? (
        <>
          <MarginBars bars={bars} onSelect={(i) => onSelect(known[i])} label={`${bars.length} roll calls by date; bar height is Yes minus No, colored by chamber`} />
          {houseMissing > 0 && !demoKey ? (
            <View style={{ gap: 6 }}>
              <Text token="small" tone="muted">
                {houseMissing.toLocaleString()} House roll calls not charted yet: their tallies load with each vote’s detail.
              </Text>
              {!wantAll && (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Button variant="quiet" onPress={onLoadAll}>
                    Load every House tally
                  </Button>
                </View>
              )}
            </View>
          ) : null}
        </>
      ) : demoKey ? (
        <KeyRequired what="Charting House margins" />
      ) : (
        <Empty>No tallies loaded yet.</Empty>
      )}
    </ChartCard>
  );
}

function PartyLineCard({
  points: data,
  total,
  mapAll,
  mapping,
  demoKey,
  onMapAll,
  onSelect,
}: {
  points: PartyLinePoint[];
  total: number;
  mapAll: boolean;
  mapping: boolean;
  demoKey: boolean;
  onMapAll: () => void;
  onSelect: (href: string) => void;
}) {
  const points = useMemo(() => partyLinePoints(data), [data]);
  return (
    <Panel>
      <PanelHead title="Party-line map" />
      <Text token="control" tone="muted">
        Each dot is a roll call, placed by the share of voting Democrats and Republicans who voted Yea. Consensus votes sit top right; party-line votes in the opposite corners. Tap a dot to inspect and open it.
      </Text>
      {!demoKey && (
        <>
          <View accessibilityLiveRegion="polite">
            <Text token="small" tone="muted" num>
              {points.length.toLocaleString()} of {total.toLocaleString()} mapped
            </Text>
          </View>
          {!mapAll ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button variant="primary" onPress={onMapAll} testID="map-every-vote">
                Map every vote
              </Button>
            </View>
          ) : mapping ? (
            <Text token="small" tone="muted">
              Loading each vote’s party totals, 6 at a time…
            </Text>
          ) : null}
        </>
      )}
      <LegendItems
        items={[
          { label: 'Senate', color: CHAMBER_COLOR.Senate },
          { label: 'House', color: CHAMBER_COLOR.House },
        ]}
      />
      {demoKey ? (
        <KeyRequired what="The party-line map" />
      ) : points.length ? (
        <PartyMap points={points} legend={null} label={`${points.length} roll calls by the share of Democrats and Republicans voting Yea, colored by chamber`} onSelect={(i) => onSelect(points[i].href)} />
      ) : (
        <Empty>{mapAll ? 'Mapping…' : 'Map every vote to place each roll call by party.'}</Empty>
      )}
    </Panel>
  );
}
