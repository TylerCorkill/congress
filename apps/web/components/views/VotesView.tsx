'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Button, Notice, Pagination, SegmentedControl, Select } from '@congress/ui';
import { day, join, legLabel, toT } from '@congress/core/format';
import { voteHref } from '@congress/core/routes';
import { measureHref, voteKey, type VoteRow } from '@congress/core/votes';
import { useVotesView, type PartyLinePoint, type VotesParams } from '@congress/core/views/votes';
import { MarginBars, PartyMap, type MarginBar, type PartyPoint } from '../charts/viz';
import { TipTable } from '../charts/core';
import { ChartCard, KeyRequired, LegendItems, LoadingRow, Panel, PanelHead, PageHeader, ResultRow, ResultsTable } from '../page';
import { Empty, Loading } from '../ui';
import { ResultPill } from './votes/parts';

// /votes: House and Senate roll calls of one session side by side (#4 "Votes"). The rows,
// the House details and the Senate splits come from useVotesView
// (@congress/core/views/votes); this draws the table and the charts.

const CHAMBER_COLOR = { Senate: 'var(--c-pass)', House: 'var(--c-house)' } as const;
const COLS = 'grid-cols-[104px_72px_60px_minmax(0,1fr)_128px_150px]';

export function VotesView(props: VotesParams) {
  const v = useVotesView(props);
  const { sort, offset, demoKey, loading, errors, page, houseTotal, houseLoaded } = v;
  return (
    <>
      <PageHeader
        eyebrow={v.eyebrow}
        title="Roll-call votes"
        actions={
          <>
            <SegmentedControl
              aria-label="Session"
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
              value={sort}
              onChange={v.setSort}
            />
          </>
        }
      />
      {errors.map((e) => (
        <Notice key={e} tone="danger">
          {e}
        </Notice>
      ))}
      {loading ? (
        <Loading msg="Loading roll calls…" />
      ) : (
        <>
          <MarginCard
            known={v.marginRows}
            chambers={v.chambers}
            houseMissing={houseTotal - houseLoaded}
            demoKey={demoKey}
            wantAll={v.wantAll}
            onLoadAll={v.loadAllHouse}
            onSelect={v.open}
          />
          <PartyLineCard points={v.points} total={v.rows.length} mapAll={v.mapAll} mapping={v.mapping} demoKey={demoKey} onMapAll={v.mapEveryVote} onSelect={v.openHref} />
          {sort === 'margin' && (demoKey ? houseTotal > 0 : houseLoaded < houseTotal) && (
            <p className="m-0 text-small text-muted">
              {demoKey
                ? 'House margins need each vote’s detail, which the demo key can’t afford: House roll calls sort last.'
                : `Loading House tallies to sort by margin: ${houseLoaded.toLocaleString()} of ${houseTotal.toLocaleString()}.`}
            </p>
          )}
          {page.length ? (
            <div className="flex flex-col gap-3.5">
              <ResultsTable head={['Date', 'Chamber', 'Roll', 'Question · measure', 'Result', 'Tally']} cols={COLS}>
                {page.map((r) =>
                  v.pendingHouse(r) ? (
                    <LoadingRow key={voteKey(r)} cols={COLS} num={`House ${r.roll}`} />
                  ) : (
                    <VoteLine key={voteKey(r)} r={r} demoKey={demoKey} />
                  ),
                )}
              </ResultsTable>
              <Pagination offset={offset} size={v.pageSize} total={v.sorted.length} hrefFor={v.pageHref} className="px-0 py-0" />
            </div>
          ) : (
            <Panel>
              <Empty>{errors.length ? 'No roll calls loaded.' : 'No roll calls match.'}</Empty>
            </Panel>
          )}
        </>
      )}
      <p className="m-0 max-w-[90ch] text-small text-muted">
        House rows come from the congress.gov <code>house-vote</code> endpoints (from the 118th Congress on); Senate rows from senate.gov roll-call XML. Both map to one{' '}
        <code>RollCall</code> shape, so the table and charts treat them alike.
      </p>
    </>
  );
}

// ---------- table row ----------

function VoteLine({ r, demoKey }: { r: VoteRow; demoKey: boolean }) {
  const href = measureHref(r);
  const label = r.leg ? legLabel(r.leg[0], r.leg[1]) : r.issue;
  const measure = label && (r.title ? `${label} · ${r.title}` : label);
  const known = r.yes != null && r.no != null;
  const total = (r.yes || 0) + (r.no || 0) || 1;
  return (
    <ResultRow cols={COLS} className="items-center">
      <span className="num text-control text-muted">{day(r.date)}</span>
      <span className="text-control font-semibold">{r.chamber}</span>
      <Link href={voteHref(r.chamber, r.congress, r.session, r.roll)} className="num text-control font-bold" aria-label={`${r.chamber} roll call ${r.roll}`}>
        {r.roll}
      </Link>
      <span className="flex min-w-0 flex-col gap-0.5 text-control">
        <span className={r.question ? undefined : 'text-muted'}>{r.question || (r.kind ? `${r.kind} vote` : 'Roll-call vote')}</span>
        {measure &&
          (href ? (
            <Link href={href} className="text-small">
              {measure}
            </Link>
          ) : (
            <span className="text-small text-muted">{measure}</span>
          ))}
      </span>
      <span>
        <ResultPill result={r.result} />
      </span>
      <span className="flex flex-col items-end gap-1 max-md:items-start">
        {known ? (
          <>
            <span className="num text-small">
              <span className="font-bold text-yes">{r.yes}</span> – <span className="font-bold text-no">{r.no}</span>
              <span className="sr-only"> (yea – nay)</span>
            </span>
            <span aria-hidden="true" className="flex h-1.5 w-[140px] overflow-hidden rounded-full bg-surface-2">
              <span className="bg-yes" style={{ width: `${((r.yes || 0) / total) * 100}%` }} />
              <span className="bg-no" style={{ width: `${((r.no || 0) / total) * 100}%` }} />
            </span>
          </>
        ) : (
          <span className="text-small text-muted" title={demoKey ? 'House tallies need an API key' : undefined}>
            –
          </span>
        )}
      </span>
    </ResultRow>
  );
}

// ---------- charts ----------

const tipFor = (r: VoteRow) => (
  <>
    <b>
      {r.chamber} roll call {r.roll} · {day(r.date)}
    </b>
    <div>{join(r.question, r.leg ? legLabel(r.leg[0], r.leg[1]) : r.issue)}</div>
    <div className="muted">
      {r.result}
      {r.yes != null && ` · ${r.yes}–${r.no}`}
    </div>
    <div className="muted">Click to open</div>
  </>
);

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
  const bars: MarginBar[] = known.map((r) => ({ t: toT(r.date), margin: (r.yes || 0) - (r.no || 0), color: CHAMBER_COLOR[r.chamber], tip: tipFor(r) }));
  return (
    <ChartCard
      title="Margin of each vote"
      blurb="Yes minus No, by date. Hover for the question; click to open."
      legend={<LegendItems items={(['Senate', 'House'] as const).filter((c) => chambers.has(c)).map((c) => ({ label: c, color: CHAMBER_COLOR[c], shape: 'square' as const }))} />}
      hideable
    >
      {bars.length ? (
        <>
          <MarginBars bars={bars} onSelect={(i) => onSelect(known[i])} label={`${bars.length} roll calls by date; bar height is Yes minus No, colored by chamber`} />
          {houseMissing > 0 && !demoKey && (
            <p className="m-0 flex flex-wrap items-center gap-3 text-small text-muted">
              {houseMissing.toLocaleString()} House roll calls not charted yet: their tallies load with each vote’s detail.
              {!wantAll && (
                <Button variant="quiet" onPress={onLoadAll}>
                  Load every House tally
                </Button>
              )}
            </p>
          )}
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
  const points = useMemo(
    () =>
      data.map(
        (p): PartyPoint & { href: string } => ({
          d: p.d,
          r: p.r,
          passed: p.passed,
          color: CHAMBER_COLOR[p.row.chamber],
          href: p.href,
          tip: (
            <>
              {tipFor(p.row)}
              <TipTable
                rows={[
                  ['var(--c-R)', 'Republicans', `${p.R[0]}–${p.R[1]}`, `${Math.round(p.r * 100)}% yea`],
                  ['var(--c-D)', 'Democrats', `${p.D[0]}–${p.D[1]}`, `${Math.round(p.d * 100)}% yea`],
                ]}
              />
            </>
          ),
        }),
      ),
    [data],
  );
  const loadingAll = mapping;

  return (
    <Panel className="flex flex-wrap gap-x-8 gap-y-5">
      <div className="flex flex-[1_1_280px] flex-col gap-2.5">
        <PanelHead title="Party-line map" />
        <p className="m-0 text-control text-muted">
          Each dot is a roll call, placed by the share of voting Democrats and Republicans who voted Yea. Consensus votes sit top right; party-line votes in the opposite corners.
          Click a dot to open it.
        </p>
        {!demoKey && (
          <>
            <span className="num text-small text-muted" aria-live="polite">
              {points.length.toLocaleString()} of {total.toLocaleString()} mapped
            </span>
            {!mapAll ? (
              <Button variant="primary" className="self-start" onPress={onMapAll}>
                Map every vote
              </Button>
            ) : (
              loadingAll && <span className="text-small text-muted">Loading each vote’s party totals, 6 at a time…</span>
            )}
          </>
        )}
        <LegendItems
          items={[
            { label: 'Senate', color: CHAMBER_COLOR.Senate },
            { label: 'House', color: CHAMBER_COLOR.House },
          ]}
        />
      </div>
      <div className="min-w-0 flex-[999_1_480px]">
        {demoKey ? (
          <KeyRequired what="The party-line map" />
        ) : points.length ? (
          <PartyMap
            points={points}
            legend={null}
            label={`${points.length} roll calls by the share of Democrats and Republicans voting Yea, colored by chamber`}
            onSelect={(i) => onSelect(points[i].href)}
          />
        ) : (
          <Empty>{mapAll ? 'Mapping…' : 'Map every vote to place each roll call by party.'}</Empty>
        )}
      </div>
    </Panel>
  );
}
