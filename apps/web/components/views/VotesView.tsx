'use client';

import Link from 'next/link';
import { pageTitle, VOTES_NAME } from '@congress/core/pageTitles';
import { useMemo } from 'react';
import { Button, CountList, DetailLayout, Empty, Frame, LoadingRows, Notice, Pager, RadioGroup, RecordSection, SearchField, Select, VoteList } from '@congress/ui';
import { currentCongress } from '@congress/core/format';
import { withParams } from '@congress/core/routes';
import type { VoteListRow } from '@congress/core/votes';
import { useVotesView, VOTES_TEXT, type VotesParams } from '@congress/core/views/votes';
import { CHAMBER_COLOR, CHAMBER_MAP_LEGEND, partyLinePoints, voteMarginBars, votesMapLabel } from '@congress/core/charts/browse';
import { MarginBars, PartyMap } from '../charts/viz';
import { Held, keepOnClick, keptRing, useKeptFocus, type Keep } from '../keepFocus';
import { ChartFigure, CongressPicker, KeyRequired, LegendItems, ListHeader, ListPage, MoreFilters } from '../page';
import { PreviousLink } from '../ui';
import { useDocumentTitle } from '../useDocumentTitle';

// /votes: House and Senate roll calls of one session. The data, the words and the actions
// come from useVotesView (@congress/core/views/votes), which the phone app draws too: the
// intro, the party-line map on request and the margin chart, the "This year" frame (beside
// them from 1100px), the filters, the count line, 50 votes and the pager.

type View = ReturnType<typeof useVotesView>;

export function VotesView(props: VotesParams) {
  const v = useVotesView(props);
  useDocumentTitle(pageTitle(VOTES_NAME));
  const { loading, errors, demoKey, sort, houseTotal, houseLoaded } = v;

  const { title, house, senate, latest } = v.thisYear;
  const known: [string, number | string | undefined][] = [
    ['House votes', house],
    ['Senate votes', senate],
    ['Latest', latest],
  ];
  const counts = known.flatMap(([label, value]) => (value === undefined ? [] : [{ label, value }]));
  // The notice's button, "Clear filters", the pager's end links and the way back a Congress all
  // go away when pressed, so focus moves to the list's count line.
  const { ref: line, keep } = useKeptFocus<HTMLParagraphElement>(v.offset);
  // An empty list's words are in the count line, which keeps the focus and so has to show something.
  const words = loading || v.page.length ? v.countLine : (v.notYet?.words ?? v.emptyText);

  return (
    <ListPage>
      <ListHeader title="Votes" blurb={v.intro} />
      {errors.map((e) => (
        <Notice key={e} tone="danger" action={<Button onPress={keep(v.refresh)}>{VOTES_TEXT.retry}</Button>}>
          {e}
        </Notice>
      ))}
      {/* Nothing voted on yet: no counts and no charts to draw from nothing. */}
      {!v.notYet && (
        <DetailLayout
          aside={
            counts.length ? (
              <Frame title={title}>
                <CountList counts={counts} />
              </Frame>
            ) : undefined
          }
        >
          {!v.noVotes && <PartyLine v={v} />}
          <div className="flex min-w-0 flex-col gap-3 empty:hidden">
            {!v.noVotes && <Margins v={v} />}
            {!loading && sort === 'margin' && (demoKey ? houseTotal > 0 : houseLoaded < houseTotal) && (
              <p className="m-0 text-small text-muted">
                {demoKey
                  ? 'House margins need each vote’s detail, which the demo key can’t afford: House roll calls sort last.'
                  : `Loading House tallies to sort by margin: ${houseLoaded.toLocaleString()} of ${houseTotal.toLocaleString()}.`}
              </p>
            )}
          </div>
        </DetailLayout>
      )}

      <RecordSection title={v.listHeading}>
        <VoteFilters v={v} session={props.session} keep={keep} />
        {/* Always here, so that a screen reader hears it change. */}
        <p ref={line} tabIndex={-1} role="status" className={`num m-0 text-muted ${words ? '' : 'sr-only'} ${keptRing}`}>
          {/* only a list still loading has no words of its own */}
          {words || 'Loading roll calls…'}
        </p>
        {loading ? (
          <LoadingRows rows={6} label="Loading roll calls…" silent={!words} />
        ) : v.page.length ? (
          <VoteList votes={v.items.map(listVote)} />
        ) : (
          v.notYet && (
            <div>
              <PreviousLink to={v.notYet.previous} keep={keep} />
            </div>
          )
        )}
        {!loading && <Pager offset={v.offset} size={v.pageSize} total={v.sorted.length} hrefFor={v.pageHref} />}
      </RecordSection>
      <p className="m-0 text-small text-muted">{VOTES_TEXT.source}</p>
    </ListPage>
  );
}

// The shared row's words as the list's props.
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

// ---------- filters ----------

// The page filter and chamber show; Congress, session, result and sort are under "More filters".
function VoteFilters({ v, session, keep }: { v: View; session: number; keep: Keep }) {
  // How many of the settings inside aren't their default.
  const count = [v.congress !== currentCongress(), !!session, !!v.result, !!v.sort].filter(Boolean).length;
  return (
    <MoreFilters
      count={count}
      shown={
        <>
          <SearchField label={VOTES_TEXT.filterLabel} value={v.pageFilter} onChange={v.setPageFilter} autoComplete="off" className="w-full tablet:w-[300px]" />
          <RadioGroup label={VOTES_TEXT.chamberLabel} options={VOTES_TEXT.chambers.map(([key, label]): [string, string] => [key, label])} value={v.chamber} onChange={v.setChamber} />
        </>
      }
      summary={
        count > 0 && (
          <Link href={withParams('/votes', { chamber: v.chamber })} scroll={false} onClick={keepOnClick(keep)} className="inline-flex min-h-11 items-center underline underline-offset-4">
            Clear filters
          </Link>
        )
      }
    >
      <CongressPicker congress={v.congress} />
      <RadioGroup
        label="Session"
        options={[
          ['1', '1st session'],
          ['2', '2nd session'],
        ]}
        value={String(v.session) as '1' | '2'}
        onChange={v.setSession}
      />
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
    </MoreFilters>
  );
}

// ---------- charts ----------

// The map is asked for: until then, what it will show and the button. The section stays
// while the lists load, so the filters under it don't jump.
function PartyLine({ v }: { v: View }) {
  const points = useMemo(() => partyLinePoints(v.points), [v.points]);
  // Both buttons here go away when pressed, so focus moves to the line that says where the
  // map is. It is always there, so that a screen reader hears it change.
  const { ref: state, keep } = useKeptFocus<HTMLParagraphElement>();
  return (
    <RecordSection title="Where the parties split">
      {v.demoKey ? (
        <KeyRequired what="The party-line map" />
      ) : (
        <div className="flex min-w-0 flex-col items-start gap-3">
          <p className="m-0 text-muted">{VOTES_TEXT.mapText}</p>
          <p ref={state} tabIndex={-1} aria-live="polite" className={`num m-0 text-small text-muted ${keptRing}`}>
            {v.mapAll ? VOTES_TEXT.mapProgress(points.length, v.mapTotal) : VOTES_TEXT.mapNote}
          </p>
          {!v.mapAll && (
            <Button variant="primary" onPress={keep(v.mapEveryVote)} isDisabled={v.loading}>
              {VOTES_TEXT.mapButton}
            </Button>
          )}
          {v.failedCount > 0 && <Notice urgent action={<Button onPress={keep(v.retry)}>{VOTES_TEXT.retry}</Button>}>{VOTES_TEXT.failed(v.failedCount)}</Notice>}
          {v.mapAll && points.length > 0 && (
            <div className="w-full min-w-0">
              <PartyMap points={points} legend={CHAMBER_MAP_LEGEND} label={votesMapLabel(points.length)} onSelect={(i) => v.openHref(points[i].href)} />
            </div>
          )}
        </div>
      )}
    </RecordSection>
  );
}

function Margins({ v }: { v: View }) {
  const known = v.marginRows;
  const bars = useMemo(() => voteMarginBars(known), [known]);
  const houseMissing = v.houseTotal - v.houseLoaded;
  return (
    <ChartFigure
      title="Margin of each vote"
      blurb="Yes minus No, by date. Hover for the question; click to open."
      legend={<LegendItems items={(['Senate', 'House'] as const).filter((c) => v.chambers.has(c)).map((c) => ({ label: c, color: CHAMBER_COLOR[c], shape: 'square' as const }))} />}
    >
      {v.loading ? (
        <LoadingRows rows={2} label="Loading tallies…" />
      ) : bars.length ? (
        <Held className="gap-3">
          {(keep) => (
        <>
          <MarginBars bars={bars} onSelect={(i) => v.open(known[i])} label={`${bars.length} roll calls by date; bar height is Yes minus No, colored by chamber`} />
          {houseMissing > 0 && !v.demoKey && (
            <p className="m-0 flex flex-wrap items-center gap-3 text-small text-muted">
              {houseMissing.toLocaleString()} House roll calls not charted yet: their tallies load with each vote’s detail.
              {!v.wantAll && (
                <Button variant="quiet" onPress={keep(v.loadAllHouse)}>
                  Load every House tally
                </Button>
              )}
            </p>
          )}
        </>
          )}
        </Held>
      ) : v.demoKey ? (
        <KeyRequired what="Charting House margins" />
      ) : (
        <Empty>No tallies loaded yet.</Empty>
      )}
    </ChartFigure>
  );
}
