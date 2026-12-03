'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi, useGetHouseVotesByCongressAndSessionQuery } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { Button, Notice, Pagination, SegmentedControl, Select } from '@congress/ui';
import { senateApi, useGetSenateVoteListQuery } from '@congress/core/store';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { allPages, toError, useAsync, useNow, useThrottled } from '@congress/core/fetching';
import { CURRENT_CONGRESS, congressFirstYear, day, join, legLabel, ordinal, partyKey, toT } from '@congress/core/format';
import { voteHref, withParams } from '@congress/core/routes';
import { houseShares, houseVoteRow, senateVoteRow, voteKey, voteOutcome, type RollCall, type VoteRow } from '@congress/core/votes';
import { MarginBars, PartyMap, type MarginBar, type PartyPoint } from '../charts/viz';
import { TipTable } from '../charts/core';
import { ChartCard, KeyRequired, LegendItems, LoadingRow, Panel, PanelHead, PageHeader, ResultRow, ResultsTable } from '../page';
import { Empty, Loading } from '../ui';
import { measureHref, ResultPill } from './votes/parts';
import { useKeyedPool } from './votes/pool';

// /votes: House and Senate roll calls of one session side by side (#4 "Votes").
// House rows come from the congress.gov house-vote list, which has no question or tally:
// each row's detail fills them in, 6 at a time, for the rows on screen (every row once
// "Map every vote" or the margin sort asks for them). Senate rows come whole from
// senate.gov's vote menu. Demo mode skips the per-vote lookups.

type HouseItem = NonNullable<G.GetHouseVotesByCongressAndSessionApiResponse['houseRollCallVotes']>[number];
type HouseDetail = NonNullable<G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse['houseRollCallVote']>;
type PartySplit = { D: [number, number]; R: [number, number] };

const PAGE = 50;
const CHAMBER_COLOR = { Senate: 'var(--c-pass)', House: 'var(--c-house)' } as const;
const COLS = 'grid-cols-[104px_72px_60px_minmax(0,1fr)_128px_150px]';
const sub0 = { subscribe: false } as const;

type Props = { chamber: '' | 'house' | 'senate'; congress: number; session: number; result: string; sort: string; offset: number };

export function VotesView({ chamber, congress, session: sessionParam, result, sort, offset }: Props) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const now = useNow();
  const [mapAll, setMapAll] = useState(false);
  const [allHouse, setAllHouse] = useState(false);
  const wantHouse = chamber !== 'senate';
  const wantSenate = chamber !== 'house';

  // Default session: the later one once its year has begun, unless it has no votes yet.
  const dflt = congress < CURRENT_CONGRESS || now >= Date.UTC(congressFirstYear(congress) + 1, 0, 3) ? 2 : 1;
  const probe = sessionParam === 0 && dflt === 2;
  const senate2 = useGetSenateVoteListQuery({ congress, session: 2 }, { skip: !probe || !wantSenate });
  const house2 = useGetHouseVotesByCongressAndSessionQuery({ congress, session: 2, limit: 1 }, { skip: !probe || !wantHouse });
  const settled = (q: { isUninitialized: boolean; isFetching: boolean; data?: unknown; error?: unknown }) => q.isUninitialized || (!q.isFetching && (q.data || q.error));
  const s2Empty = probe && settled(senate2) && settled(house2) && !senate2.data?.votes.length && !house2.data?.houseRollCallVotes?.length;
  const session = sessionParam || (s2Empty ? 1 : dflt);

  const senate = useGetSenateVoteListQuery({ congress, session }, { skip: !wantSenate });
  const house = useAsync(
    (signal) =>
      allPages(
        (o, l) => dispatch(congressApi.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: session as 1 | 2, offset: o, limit: l }, sub0)).unwrap(),
        (r) => r.houseRollCallVotes,
        // The DEMO_KEY gets the newest page only: about 10 requests an hour.
        { maxPages: demoKey ? 1 : 6, signal },
      ),
    [congress, session, demoKey],
    wantHouse,
  );
  const houseItems = useMemo(() => (house.data || []) as HouseItem[], [house.data]);
  const houseByKey = useMemo(
    () => new Map(houseItems.map((h) => [voteKey({ chamber: 'House', session: h.sessionNumber ?? session, roll: h.rollCallNumber ?? 0 }), h])),
    [houseItems, session],
  );

  const senateRows = useMemo(() => (senate.data?.votes || []).map((v) => senateVoteRow(congress, session, v)), [senate.data, congress, session]);
  // Which House details to load: this page's rows (the page order doesn't need them), or
  // every row for the map and the margin sort.
  const wantAll = mapAll || allHouse || sort === 'margin';
  const houseKeys = useMemo(() => {
    if (!wantHouse) return [];
    if (wantAll) return [...houseByKey.keys()];
    const base = [...[...houseByKey.values()].map((h) => houseVoteRow(h)), ...(wantSenate ? senateRows : [])];
    return arrange(base, result, '', offset)
      .page.filter((r) => r.chamber === 'House')
      .map(voteKey);
  }, [wantHouse, wantSenate, wantAll, houseByKey, senateRows, result, offset]);
  const houseDetails = useThrottled(
    useKeyedPool<HouseDetail>(
      houseKeys,
      async (k) => {
        const h = houseByKey.get(k)!;
        const r = await dispatch(
          congressApi.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate(
            { congress, session: (h.sessionNumber ?? session) as 1 | 2, voteNumber: h.rollCallNumber ?? 0 },
            sub0,
          ),
        ).unwrap();
        if (!r.houseRollCallVote) throw new Error('No detail');
        return r.houseRollCallVote;
      },
      !demoKey,
    ),
  );
  const senateSplits = useThrottled(
    useKeyedPool<PartySplit>(
      mapAll && !demoKey ? senateRows.map(voteKey) : [],
      async (k) => {
        const roll = Number(k.split('-')[1]);
        const rc: RollCall = await dispatch(senateApi.endpoints.getSenateVote.initiate({ congress, session, roll }, sub0)).unwrap();
        const s: PartySplit = { D: [0, 0], R: [0, 0] };
        for (const m of rc.members) {
          const p = partyKey(m.party);
          if (p === 'I' || (m.vote !== 'Yes' && m.vote !== 'No')) continue;
          s[p][m.vote === 'Yes' ? 0 : 1]++;
        }
        return s;
      },
      !demoKey,
    ),
  );

  const rows = useMemo(() => {
    const out: VoteRow[] = [];
    if (wantHouse) for (const [k, h] of houseByKey) out.push(houseVoteRow(h, houseDetails.get(k)));
    if (wantSenate) out.push(...senateRows);
    return out;
  }, [wantHouse, wantSenate, houseByKey, houseDetails, senateRows]);

  const { filtered, sorted, page } = arrange(rows, result, sort, offset);

  const go = (o: Record<string, unknown>) =>
    router.push(withParams('/votes', { chamber, congress: congress === CURRENT_CONGRESS ? '' : congress, session: sessionParam || '', result, sort, ...o }), { scroll: false });
  const pageHref = (o: number) =>
    withParams('/votes', { chamber, congress: congress === CURRENT_CONGRESS ? '' : congress, session: sessionParam || '', result, sort, offset: o || '' });

  const loading = (wantHouse && house.loading) || (wantSenate && senate.isLoading);
  const errors = [
    wantHouse && house.error && `House roll calls: ${house.error.message}`,
    wantSenate && senate.error && `Senate roll calls: ${toError(senate.error).message}`,
  ].filter(Boolean) as string[];
  const houseTotal = wantHouse ? houseItems.length : 0;
  const houseLoaded = [...houseByKey.keys()].filter((k) => houseDetails.has(k)).length;

  return (
    <>
      <PageHeader
        eyebrow={`${ordinal(congress)} Congress · ${ordinal(session)} session`}
        title="Roll-call votes"
        actions={
          <>
            <SegmentedControl
              aria-label="Session"
              options={[
                ['1', '1st session'],
                ['2', '2nd session'],
              ]}
              value={String(session) as '1' | '2'}
              onChange={(s) => go({ session: s, offset: '' })}
            />
            <Select
              label="Result"
              options={[
                { id: '', label: 'Any result' },
                { id: 'passed', label: 'Passed or agreed to' },
                { id: 'failed', label: 'Failed or rejected' },
              ]}
              value={result === 'passed' || result === 'failed' ? result : ''}
              onChange={(r) => go({ result: r, offset: '' })}
            />
            <Select
              label="Sort"
              options={[
                { id: '', label: 'Newest first' },
                { id: 'margin', label: 'Closest margin' },
              ]}
              value={sort === 'margin' ? 'margin' : ''}
              onChange={(s) => go({ sort: s, offset: '' })}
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
            rows={filtered}
            houseMissing={houseTotal - houseLoaded}
            demoKey={demoKey}
            wantAll={wantAll}
            onLoadAll={() => setAllHouse(true)}
            onSelect={(r) => router.push(voteHref(r.chamber, r.congress, r.session, r.roll))}
          />
          <PartyLineCard
            houseDetails={houseDetails}
            houseByKey={houseByKey}
            senateRows={wantSenate ? senateRows : []}
            senateSplits={senateSplits}
            total={rows.length}
            mapAll={mapAll}
            onMapAll={() => setMapAll(true)}
          />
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
                  r.chamber === 'House' && !r.question && !demoKey && !houseDetails.has(voteKey(r)) ? (
                    <LoadingRow key={voteKey(r)} cols={COLS} num={`House ${r.roll}`} />
                  ) : (
                    <VoteLine key={voteKey(r)} r={r} demoKey={demoKey} />
                  ),
                )}
              </ResultsTable>
              <Pagination offset={offset} size={PAGE} total={sorted.length} hrefFor={pageHref} className="px-0 py-0" />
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

// Result filter, sort (newest first or closest margin; unknown tallies last) and the page.
function arrange(rows: VoteRow[], result: string, sort: string, offset: number) {
  const filtered = result === 'passed' || result === 'failed' ? rows.filter((r) => voteOutcome(r.result) === result) : rows;
  const newest = (a: VoteRow, b: VoteRow) => b.date.localeCompare(a.date) || a.chamber.localeCompare(b.chamber) || b.roll - a.roll;
  const margin = (r: VoteRow) => (r.yes != null && r.no != null ? Math.abs(r.yes - r.no) : Infinity);
  const sorted = [...filtered].sort(sort === 'margin' ? (a, b) => margin(a) - margin(b) || newest(a, b) : newest);
  return { filtered, sorted, page: sorted.slice(offset, offset + PAGE) };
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
  rows,
  houseMissing,
  demoKey,
  wantAll,
  onLoadAll,
  onSelect,
}: {
  rows: VoteRow[];
  houseMissing: number;
  demoKey: boolean;
  wantAll: boolean;
  onLoadAll: () => void;
  onSelect: (r: VoteRow) => void;
}) {
  const known = useMemo(
    () => rows.filter((r) => r.yes != null && r.no != null).sort((a, b) => a.date.localeCompare(b.date) || a.chamber.localeCompare(b.chamber) || a.roll - b.roll),
    [rows],
  );
  const bars: MarginBar[] = known.map((r) => ({ t: toT(r.date), margin: (r.yes || 0) - (r.no || 0), color: CHAMBER_COLOR[r.chamber], tip: tipFor(r) }));
  const chambers = new Set(rows.map((r) => r.chamber));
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
  houseDetails,
  houseByKey,
  senateRows,
  senateSplits,
  total,
  mapAll,
  onMapAll,
}: {
  houseDetails: Map<string, HouseDetail | null>;
  houseByKey: Map<string, HouseItem>;
  senateRows: VoteRow[];
  senateSplits: Map<string, PartySplit | null>;
  total: number;
  mapAll: boolean;
  onMapAll: () => void;
}) {
  const router = useRouter();
  const demoKey = useDemoKey();
  const points = useMemo(() => {
    const out: (PartyPoint & { href: string })[] = [];
    const share = ([y, n]: [number, number]) => (y + n ? y / (y + n) : null);
    for (const k of houseByKey.keys()) {
      const v = houseDetails.get(k);
      if (!v) continue;
      const { D, R, d, r } = houseShares(v.votePartyTotal);
      if (d == null || r == null) continue; // quorum calls etc.
      const row = houseVoteRow(houseByKey.get(k)!, v);
      out.push({
        d,
        r,
        passed: voteOutcome(row.result) !== 'failed',
        color: CHAMBER_COLOR.House,
        href: voteHref('House', row.congress, row.session, row.roll),
        tip: (
          <>
            {tipFor(row)}
            <TipTable
              rows={[
                ['var(--c-R)', 'Republicans', `${R?.yeaTotal}–${R?.nayTotal}`, `${Math.round(r * 100)}% yea`],
                ['var(--c-D)', 'Democrats', `${D?.yeaTotal}–${D?.nayTotal}`, `${Math.round(d * 100)}% yea`],
              ]}
            />
          </>
        ),
      });
    }
    for (const row of senateRows) {
      const s = senateSplits.get(voteKey(row));
      if (!s) continue;
      const d = share(s.D);
      const r = share(s.R);
      if (d == null || r == null) continue;
      out.push({
        d,
        r,
        passed: voteOutcome(row.result) !== 'failed',
        color: CHAMBER_COLOR.Senate,
        href: voteHref('Senate', row.congress, row.session, row.roll),
        tip: (
          <>
            {tipFor(row)}
            <TipTable
              rows={[
                ['var(--c-R)', 'Republicans', `${s.R[0]}–${s.R[1]}`, `${Math.round(r * 100)}% yea`],
                ['var(--c-D)', 'Democrats', `${s.D[0]}–${s.D[1]}`, `${Math.round(d * 100)}% yea`],
              ]}
            />
          </>
        ),
      });
    }
    return out;
  }, [houseDetails, houseByKey, senateRows, senateSplits]);
  const loadingAll = mapAll && (senateRows.some((r) => !senateSplits.has(voteKey(r))) || [...houseByKey.keys()].some((k) => !houseDetails.has(k)));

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
            onSelect={(i) => router.push(points[i].href)}
          />
        ) : (
          <Empty>{mapAll ? 'Mapping…' : 'Map every vote to place each roll call by party.'}</Empty>
        )}
      </div>
    </Panel>
  );
}
