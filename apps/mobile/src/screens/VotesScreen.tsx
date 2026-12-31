import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { CHAMBER_COLOR, CHAMBER_MAP_LEGEND, partyLinePoints, voteMarginBars, votesMapLabel } from '@congress/core/charts/browse';
import { currentCongress } from '@congress/core/format';
import { withParams } from '@congress/core/routes';
import { useVotesView, VOTES_TEXT, type VotesParams } from '@congress/core/views/votes';
import type { VoteListRow, VoteRow } from '@congress/core/votes';
import { Button, DetailLayout, Empty, FactList, Frame, Loading, Notice, Pager, RecordSection, SearchField, SegmentedControl, Select, shownFacts, VoteList } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { MarginBars, PartyMap } from '~/charts';
import { ChartFigure, CongressPicker, FilterGroup, FilterPanel, FiltersButton, KeyRequired, LegendItems, NothingYet, PageHeader, ScreenScroll, Sheet, useKeepPlace, useScrollTo } from './kit';

// /votes: House and Senate roll calls of one session. useVotesView (@congress/core/views/votes)
// drawn natively, saying what the web page says: the intro, the party-line map on request and
// the margin chart, the "This year" frame (beside them from 1100), the page filter and chamber,
// Congress, session, result and sort in the filter sheet, the count line, 50 votes and the pager.
// Filters and paging change this screen's params in place (src/navigation.tsx).

type View_ = ReturnType<typeof useVotesView>;

export function VotesScreen(props: VotesParams) {
  const t = useTheme();
  const v = useVotesView(props);
  const { loading, errors, demoKey, sort, houseTotal, houseLoaded } = v;
  const [sheet, setSheet] = useState(false);
  const filtersButton = useRef<ComponentRef<typeof View>>(null);
  // Filters set in the sheet; the chamber is on the screen.
  const active = [v.congress !== currentCongress(), !!props.session, !!v.result, !!v.sort].filter(Boolean).length;

  const { title, house, senate, latest } = v.thisYear;
  const facts = [
    { label: 'House votes', value: house?.toLocaleString() },
    { label: 'Senate votes', value: senate?.toLocaleString() },
    { label: 'Latest', value: latest },
  ];

  return (
    <ScreenScroll title="Votes" share={false} onRefresh={v.refresh} refreshing={v.refreshing}>
      <PageHeader title="Votes" blurb={v.intro} />
      {errors.map((e) => (
        <Notice key={e} tone="danger" action={<Button onPress={v.refresh}>{VOTES_TEXT.retry}</Button>}>
          {e}
        </Notice>
      ))}
      {/* Nothing voted on yet: no counts and no charts to draw from nothing. */}
      {!v.notYet && (
        <DetailLayout
          aside={
            shownFacts(facts).length ? (
              <Frame title={title}>
                <FactList facts={facts} />
              </Frame>
            ) : undefined
          }
        >
          {v.noVotes ? null : <PartyLine v={v} />}
          {v.noVotes ? null : (
            <View style={{ gap: t.spacing.unit * 3 }}>
              <Margins v={v} />
              {!loading && sort === 'margin' && (demoKey ? houseTotal > 0 : houseLoaded < houseTotal) ? (
                <Text token="small" tone="muted">
                  {demoKey
                    ? 'House margins need each vote’s detail, which the demo key can’t afford: House roll calls sort last.'
                    : `Loading House tallies to sort by margin: ${houseLoaded.toLocaleString()} of ${houseTotal.toLocaleString()}.`}
                </Text>
              ) : null}
            </View>
          )}
        </DetailLayout>
      )}
      <ListSection title={v.listHeading} offset={v.offset}>
        <SearchField label={VOTES_TEXT.filterLabel} value={v.pageFilter} onChange={v.setPageFilter} />
        <View style={{ gap: 6 }}>
          <Text token="bodyStrong">{VOTES_TEXT.chamberLabel}</Text>
          <SegmentedControl
            aria-label={VOTES_TEXT.chamberLabel}
            options={VOTES_TEXT.chambers.map(([key, label]): [string, string] => [key, label])}
            value={v.chamber}
            onChange={v.setChamber}
          />
        </View>
        <View style={{ flexDirection: 'row' }}>
          <FiltersButton ref={filtersButton} count={active} onPress={() => setSheet(true)} />
        </View>
        {/* Always here, so that TalkBack hears it change; out of the flow while it is empty. */}
        <View accessibilityLiveRegion="polite" style={v.countLine ? undefined : { position: 'absolute' }}>
          <Text token="small" tone="muted" num>
            {v.countLine}
          </Text>
        </View>
        {loading ? (
          <Loading msg="Loading roll calls…" />
        ) : (
          <>
            {v.page.length ? <VoteList votes={v.items.map(listVote)} /> : v.notYet ? <NothingYet {...v.notYet} /> : <Empty>{v.emptyText}</Empty>}
            <Pager offset={v.offset} size={v.pageSize} total={v.sorted.length} hrefFor={v.pageHref} />
          </>
        )}
      </ListSection>
      <Text token="small" tone="muted">
        {VOTES_TEXT.source}
      </Text>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" returnTo={filtersButton}>
        <VoteFilters v={v} clearHref={active ? withParams('/votes', { chamber: v.chamber }) : undefined} />
      </Sheet>
    </ScreenScroll>
  );
}

// The shared row's words as the list's props: plain values, so a row redraws only when its own change.
const listVote = (r: VoteListRow) => ({
  key: r.key,
  number: r.number,
  date: r.date || undefined,
  title: r.title,
  href: r.href,
  question: r.question || undefined,
  measure: r.measureLabel || undefined,
  measureHref: r.measureHref ?? undefined,
  yes: r.yes,
  no: r.no,
  totalsPending: r.totals === 'loading',
  noTotalsReason: r.totalsNote,
  result: r.result || undefined,
  testID: 'vote-row',
});

// The list under its heading. A new page starts at the top of it, not where the last one ended.
function ListSection({ title, offset, children }: { title: string; offset: number; children: ReactNode }) {
  const t = useTheme();
  const scrollTo = useScrollTo();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const shown = useRef(offset);
  // A rotation goes back to the same part of the list, whose rows are shorter when wide.
  useKeepPlace([ref]);
  useEffect(() => {
    if (shown.current === offset) return;
    shown.current = offset;
    scrollTo(ref);
  }, [offset, scrollTo]);
  return (
    <View ref={ref} collapsable={false}>
      <RecordSection title={title}>
        <View style={{ gap: t.spacing.unit * 3 }}>{children}</View>
      </RecordSection>
    </View>
  );
}

function VoteFilters({ v, clearHref }: { v: View_; clearHref?: string }) {
  return (
    <FilterPanel clearHref={clearHref}>
      <CongressPicker path="/votes" congress={v.congress} />
      <FilterGroup legend="Session">
        <SegmentedControl
          aria-label="Session"
          options={[
            ['1', '1st session'],
            ['2', '2nd session'],
          ]}
          value={String(v.session) as '1' | '2'}
          onChange={v.setSession}
        />
      </FilterGroup>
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
      <Select
        label="Sort"
        options={[
          { id: '', label: 'Newest first' },
          { id: 'margin', label: 'Closest margin' },
        ]}
        value={v.sort}
        onChange={v.setSort}
      />
    </FilterPanel>
  );
}

// ---------- charts ----------

// The map is asked for: until then, what it will show and the button.
function PartyLine({ v }: { v: View_ }) {
  const t = useTheme();
  const points = useMemo(() => partyLinePoints(v.points), [v.points]);
  return (
    <RecordSection title="Where the parties split">
      {v.demoKey ? (
        <KeyRequired what="The party-line map" />
      ) : (
        <View style={{ gap: t.spacing.unit * 3 }}>
          <Text tone="muted">{VOTES_TEXT.mapText}</Text>
          {v.mapAll ? (
            <View accessibilityLiveRegion="polite">
              <Text token="small" tone="muted" num>
                {VOTES_TEXT.mapProgress(points.length, v.mapTotal)}
              </Text>
            </View>
          ) : (
            <>
              <Text token="small" tone="muted">
                {VOTES_TEXT.mapNote}
              </Text>
              <View style={{ alignSelf: 'flex-start' }}>
                <Button variant="primary" onPress={v.mapEveryVote} isDisabled={v.loading} testID="map-every-vote">
                  {VOTES_TEXT.mapButton}
                </Button>
              </View>
            </>
          )}
          {v.failedCount > 0 && (
            <Notice action={<Button onPress={v.retry}>{VOTES_TEXT.retry}</Button>}>{VOTES_TEXT.failed(v.failedCount)}</Notice>
          )}
          {v.mapAll && points.length > 0 && <PartyMap points={points} legend={CHAMBER_MAP_LEGEND} label={votesMapLabel(points.length)} onSelect={(i) => v.openHref(points[i].href)} />}
        </View>
      )}
    </RecordSection>
  );
}

function Margins({ v }: { v: View_ }) {
  const known: VoteRow[] = v.marginRows;
  const bars = useMemo(() => voteMarginBars(known), [known]);
  const houseMissing = v.houseTotal - v.houseLoaded;
  return (
    <ChartFigure
      title="Margin of each vote"
      blurb="Yes minus No, by date. Tap a bar for the question, then open it."
      legend={<LegendItems items={(['Senate', 'House'] as const).filter((c) => v.chambers.has(c)).map((c) => ({ label: c, color: CHAMBER_COLOR[c], shape: 'square' as const }))} />}
    >
      {v.loading ? (
        <Loading msg="Loading tallies…" />
      ) : bars.length ? (
        <>
          <MarginBars bars={bars} onSelect={(i) => v.open(known[i])} label={`${bars.length} roll calls by date; bar height is Yes minus No, colored by chamber`} />
          {houseMissing > 0 && !v.demoKey ? (
            <View style={{ gap: 6 }}>
              <Text token="small" tone="muted">
                {houseMissing.toLocaleString()} House roll calls not charted yet: their tallies load with each vote’s detail.
              </Text>
              {!v.wantAll && (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Button variant="quiet" onPress={v.loadAllHouse}>
                    Load every House tally
                  </Button>
                </View>
              )}
            </View>
          ) : null}
        </>
      ) : v.demoKey ? (
        <KeyRequired what="Charting House margins" />
      ) : (
        <Empty>No tallies loaded yet.</Empty>
      )}
    </ChartFigure>
  );
}
