import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useNavigator } from '@congress/core/nav';
import { useAppDispatch, useGetSenateVoteListQuery } from '@congress/core/store';
import { allPages, pool, useAsync, useNow } from '@congress/core/fetching';
import { congressStart, fmtDay, lc, todayIso, type PartyKey } from '@congress/core/format';
import { useNominationPipeline } from '@congress/core/browse/viz';
import { useBill, useBillPage } from '@congress/core/views/bill';
import { useMemberFingerprint } from '@congress/core/views/member';
import { useVotesView } from '@congress/core/views/votes';
import { useRollCall } from '@congress/core/views/rollCall';
import type { RollCall, VoteMember, VoteRef } from '@congress/core/votes';
import { congressBuckets, monthBuckets, reachRows, type FPItem } from '@congress/core/fingerprint';
import { progressData, supportData, voteChartRow } from '@congress/core/charts/bill';
import { calMeetings, houseVotePoints, CHAMBER_COLOR, CHAMBER_MAP_LEGEND, meetingCalendar, meetingCalendarTable, nominationVotes, partyLinePoints, recordIssues, voteMarginBars, votesMapLabel, type CalMeeting } from '@congress/core/charts/browse';
import { areaTiles, HALF_LINE_NOTE, PARTY_COLOR, type StateTileData } from '@congress/core/charts/fingerprint';
import { STATE_GRID, stateName } from '@congress/core/fingerprint';
import type { CalendarPick } from '@congress/core/charts/viz';
import { useTheme } from '~/theme';
import { BarList, Button, Card, DivergingBars, MeetingCalendar, ShareBars, StateTileMap } from '@congress/ui';
import { Screen, Text as Txt } from '@congress/ui/native';
import {
  AmendmentLegend,
  BarRows,
  TableToggle,
  CongressBars,
  MarginBars,
  MarginsChart,
  MonthBars,
  PartyBars,
  PartyMap,
  ProgressChart,
  RecordChart,
  SeatChart,
  ShareBar,
  SupportChart,
  Treemap,
  VoteChart,
} from '.';
import { Legend } from './frame';
import { hideChartTip } from './tip';

// Development-only gallery of every native chart, on live data through the store (a bill,
// the Votes page, the Browse collections, a member's fingerprint) and, for the group
// fingerprint panels whose aggregate takes minutes to build, small fixtures. Open it at
// congress:///(tabs)/(browse)/dev/charts (`?only=<section>` shows one section).

type SectionKey = 'bill' | 'votes' | 'browse' | 'member' | 'fingerprint';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card padded style={{ gap: 8 }}>
      <Txt token="heading" accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </Card>
  );
}
const Waiting = ({ what }: { what: string }) => <Txt tone="muted">Loading {what}…</Txt>;

export function ChartGallery({ only }: { only?: string }) {
  const t = useTheme();
  const show = (s: SectionKey) => !only || only === s;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Chart gallery' }} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.card, gap: 16 }} onScrollBeginDrag={() => hideChartTip()}>
        {show('bill') && <BillCharts />}
        {show('votes') && <VotesCharts />}
        {show('browse') && <BrowseCharts />}
        {show('member') && <MemberCharts />}
        {show('fingerprint') && <GroupFixtures />}
      </ScrollView>
    </Screen>
  );
}

// ---------- the bill page (H.R. 82, 118th: Social Security Fairness Act) ----------

const BILL = { congress: 118, type: 'hr' as const, number: 82 };

function BillCharts() {
  const b = useBill(BILL);
  if (b.status !== 'ready' || !b.bill || !b.actions) return <Section title="Bill">{b.status === 'error' ? <Txt tone="danger">Bill failed to load</Txt> : <Waiting what="H.R. 82" />}</Section>;
  return <BillReady bill={b.bill} actions={b.actions} arg={b.arg} refreshKey={b.refreshKey} />;
}

function BillReady(props: Parameters<typeof useBillPage>[0]) {
  const v = useBillPage(props);
  const amendments = v.amendmentsQ.data;
  const p = useMemo(
    () => progressData({ bill: props.bill, actions: v.uniqActions, stages: v.stages, progress: v.progress, amendments: amendments || [] }),
    [props.bill, v.uniqActions, v.stages, v.progress, amendments],
  );
  const cosponsors = v.cosponsorsQ.data;
  const s = useMemo(() => (cosponsors ? supportData(props.bill, cosponsors) : null), [props.bill, cosponsors]);
  const [loaded, setLoaded] = useState<Map<number, RollCall>>(new Map());
  const [pickedVote, setPickedVote] = useState('');
  const refs = v.votes.slice(0, 12);
  const rows = useMemo(
    () =>
      [...loaded.entries()]
        .map(([i, data]) => ({ v: refs[i], data }))
        .sort((a, b) => String(a.v.date).localeCompare(String(b.v.date)) || a.v.roll - b.v.roll)
        .map(({ v: r, data }) => voteChartRow(r, data)),
    // refs is a slice of v.votes, stable while v.votes is
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded, v.votes],
  );
  return (
    <>
      <Section title={`Progress and amendments · ${v.name}`}>
        {p ? (
          <>
            <Txt token="small" tone="muted">
              {fmtDay(p.firstT)} – {fmtDay(p.lastT)} · {p.spanDays.toLocaleString()} days
            </Txt>
            {p.amendments.length > 0 && <AmendmentLegend />}
            <ProgressChart rows={p.rows} actions={p.actions} amendments={p.amendments} />
          </>
        ) : (
          <Waiting what="actions" />
        )}
      </Section>
      <Section title="Cosponsor support">
        {s ? (
          <>
            <Txt token="control" weight={600}>
              Support by party
            </Txt>
            <PartyBars counts={s.counts} total={s.supporters.length} />
            <Txt token="control" weight={600}>
              Support over time
            </Txt>
            <SupportChart events={s.events} start={s.start} end={s.end} />
          </>
        ) : (
          <Waiting what="cosponsors" />
        )}
      </Section>
      <Section title="Yes share by party">
        {refs.map((r, i) => (
          <RollCallLoader key={`${r.chamber}-${r.session}-${r.roll}`} vref={r} onData={(d) => setLoaded((m) => (m.get(i) === d ? m : new Map(m).set(i, d)))} />
        ))}
        {rows.length > 1 ? <VoteChart votes={rows} onSelect={(i) => setPickedVote(`Picked ${rows[i].label} (the web scrolls to it)`)} /> : <Waiting what="roll calls" />}
        {pickedVote ? (
          <Txt token="small" tone="accent">
            {pickedVote}
          </Txt>
        ) : null}
      </Section>
    </>
  );
}

function RollCallLoader({ vref, onData }: { vref: VoteRef; onData: (d: RollCall) => void }) {
  const { data } = useRollCall(vref);
  useEffect(() => {
    if (data) onData(data);
  }, [data, onData]);
  return null;
}

// ---------- the seat charts of the roll-call screens ----------

// Senators, or representatives, by party: yes, no, not voting.
const seated = (rows: [string, number, number, number][]): VoteMember[] =>
  rows.flatMap(([party, ...counts]) =>
    counts.flatMap((n, i) => Array.from({ length: n }, () => ({ name: '', lastName: '', party, state: '', vote: (['Yes', 'No', 'Not Voting'] as const)[i] }))),
  );
const HOUSE_355 = seated([['D', 207, 0, 6], ['I', 1, 0, 0], ['R', 168, 43, 6]]);
const SENATE_301 = seated([['D', 0, 44, 1], ['I', 0, 2, 0], ['R', 51, 0, 2]]);

/** A live roll call's seats; its fixture when the server can't give it (no API key). */
function Seats({ title, vref, fixture }: { title: string; vref: VoteRef; fixture: VoteMember[] }) {
  const { data, error } = useRollCall(vref);
  const members = data?.members ?? (error ? fixture : null);
  return (
    <Section title={data || !error ? title : `${title} (fixture)`}>
      {members ? <SeatChart members={members} /> : <Waiting what="member votes" />}
    </Section>
  );
}

// ---------- /votes (119th, 1st session) ----------

function VotesCharts() {
  const v = useVotesView({ chamber: '', congress: 119, session: 1, result: '', sort: '', offset: 0 });
  const bars = useMemo(() => voteMarginBars(v.marginRows), [v.marginRows]);
  const points = useMemo(() => partyLinePoints(v.points), [v.points]);
  return (
    <>
      <Seats title="Seats · House vote 355" vref={{ chamber: 'House', congress: 119, session: 2, roll: 355 }} fixture={HOUSE_355} />
      <Seats title="Seats · Senate vote 301" vref={{ chamber: 'Senate', congress: 119, session: 2, roll: 301 }} fixture={SENATE_301} />
      <Section title="Party-line map">
        <Txt token="small" tone="muted">
          {points.length} of {v.mapTotal} mapped
        </Txt>
        {!v.mapAll && <Button variant="primary" onPress={v.mapEveryVote}>Map every vote</Button>}
        {points.length > 0 && <PartyMap points={points} legend={CHAMBER_MAP_LEGEND} onSelect={(i) => v.openHref(points[i].href)} label={votesMapLabel(points.length)} />}
      </Section>
      <Section title="Margin of each vote">
        <Legend items={(['House', 'Senate'] as const).map((c) => ({ text: c, color: CHAMBER_COLOR[c] }))} />
        {bars.length ? <MarginBars bars={bars} onSelect={(i) => v.open(v.marginRows[i])} label={`${bars.length} roll calls by date; bar height is Yes minus No, colored by chamber`} /> : <Waiting what="tallies" />}
      </Section>
    </>
  );
}

// ---------- Browse collections (119th Congress) ----------

const sub0 = { subscribe: false } as const;

function BrowseCharts() {
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const now = useNow();
  const congress = 119;

  // nominations: Senate cloture and confirmation votes
  const s1 = useGetSenateVoteListQuery({ congress, session: 1 });
  const s2 = useGetSenateVoteListQuery({ congress, session: 2 });
  const noms = useMemo(() => nominationVotes([s1.data, s2.data], congress), [s1.data, s2.data]);
  /* v8 ignore next -- the list only shows the stages, so nothing is ever picked or cleared */
  const stands = useNominationPipeline({ congress, total: 0, showItems: () => {}, clearSignal: 0 });

  // house-votes: the newest 40 roll calls' details
  const house = useAsync(
    async (signal) => {
      const list = (await dispatch(api.endpoints.getHouseVotesByCongress.initiate({ congress, limit: 40 }, sub0)).unwrap()).houseRollCallVotes || [];
      const out: G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse[] = [];
      await pool(
        list,
        6,
        async (v) => {
          out.push(
            await dispatch(
              api.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress, session: Number(v.sessionNumber) as 1 | 2, voteNumber: Number(v.rollCallNumber) }, sub0),
            ).unwrap(),
          );
        },
        signal,
      );
      return out;
    },
    [congress],
  );
  const housePoints = useMemo(() => houseVotePoints(house.data || []), [house.data]);

  // daily-record: the newest 20 issues
  const record = useAsync(
    async (signal) => {
      const list = (await dispatch(api.endpoints.getDailyCongressionalRecords.initiate({ limit: 20 }, sub0)).unwrap()).dailyCongressionalRecord || [];
      const out: G.GetDailyCongressionalRecordIssueApiResponse[] = [];
      await pool(
        list,
        6,
        async (d) => {
          out.push(await dispatch(api.endpoints.getDailyCongressionalRecordIssue.initiate({ volumeNumber: Number(d.volumeNumber), issueNumber: Number(d.issueNumber) }, sub0)).unwrap());
        },
        signal,
      );
      return out;
    },
    [],
  );
  const issues = useMemo(() => recordIssues(record.data || []), [record.data]);
  const issueBars = useMemo(() => issues.map((x) => x.bar), [issues]);

  // meetings: the 60 most recently updated meetings' details
  const meetingsQ = useAsync(
    async (signal) => {
      const list = await allPages(
        (offset, limit) => dispatch(api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit: Math.min(limit, 60) }, sub0)).unwrap(),
        (r) => r.committeeMeetings,
        { maxPages: 1, signal },
      );
      const out: G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse[] = [];
      await pool(
        list,
        6,
        async (m) => {
          out.push(
            await dispatch(
              api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: lc(m.chamber) as 'house', eventId: String(m.eventId) }, sub0),
            ).unwrap(),
          );
        },
        signal,
      );
      return out;
    },
    [congress],
  );
  const meetings = useMemo(() => calMeetings(meetingsQ.data || []), [meetingsQ.data]);
  const cal = useMemo(() => meetingCalendar(meetings.values(), todayIso(), now), [meetings, now]);
  const [picked, setPickedDay] = useState<CalendarPick<CalMeeting> | null>(null);

  return (
    <>
      <Section title="Where they stand (nominations)">
        {stands.bars.some((b) => b.value) ? <BarList label="Nominations by stage" items={stands.bars} /> : <Waiting what="nominations" />}
      </Section>
      <Section title="How close were the votes? (nominations)">
        {noms.length ? <MarginsChart votes={noms} start={congressStart(congress)} end={Math.min(now, congressStart(congress + 1))} onSelect={(i) => nav.push(noms[i].href)} /> : <Waiting what="Senate votes" />}
      </Section>
      <Section title="Party-line map (house-votes)">
        {housePoints.length ? <PartyMap points={housePoints} label="Each House roll call by the share of Democrats and Republicans voting Yea" onSelect={(i) => nav.push(housePoints[i].href)} /> : <Waiting what="House votes" />}
      </Section>
      <Section title="Pages per issue (daily-record)">
        {issueBars.length ? <RecordChart issues={issueBars} onSelect={(i) => nav.push(issues[i].href)} /> : <Waiting what="issues" />}
      </Section>
      <Section title="Committee calendar (meetings)">
        {cal.strips.length ? (
          <>
            <MeetingCalendar strips={cal.strips} start={cal.start} weeks={cal.weeks} today={cal.today} selected={picked} onSelect={setPickedDay} />
            <TableToggle table={() => meetingCalendarTable(cal)} />
          </>
        ) : (
          <Waiting what="meetings" />
        )}
        {picked && (
          <View style={{ gap: 4 }}>
            <Txt token="heading">
              {picked.strip} · {fmtDay(picked.t)}
            </Txt>
            {picked.list.map((m) => (
              <Txt key={m.href} token="small" tone="accent">
                {m.title || 'Untitled meeting'}
              </Txt>
            ))}
          </View>
        )}
      </Section>
    </>
  );
}

// ---------- a member's fingerprint (Schumer, S000148) ----------

function MemberCharts() {
  const nav = useNavigator();
  const career = useMemberFingerprint({ id: 'S000148', total: 4000, state: 'NY', party: 'D', fp: 0 });
  const one = useMemberFingerprint({ id: 'S000148', total: 4000, state: 'NY', party: 'D', fp: 118 });
  const [picked, setPick] = useState<string | null>(null);
  const tiles = useMemo(() => areaTiles(career.items, { scopeNote: 'all his bills' }), [career.items]);
  const reach = useMemo(() => reachRows(career.items), [career.items]);
  const congresses = useMemo(() => congressBuckets(career.items), [career.items]);
  const months = useMemo(() => (one.congress ? monthBuckets(one.items, one.congress, one.now) : []), [one.items, one.congress, one.now]);
  if (!career.items.length) return <Section title="Member fingerprint">{career.q.error ? <Txt tone="danger">{career.q.error.message}</Txt> : <Waiting what="sponsored bills" />}</Section>;
  return (
    <Section title="Member fingerprint · Schumer">
      <Treemap tiles={tiles} selected={picked} onPick={(k) => setPick(k === picked ? null : k)} label="Bills by policy area, all congresses" />
      {picked && (
        <Txt token="small" tone="accent">
          Picked: {picked}
        </Txt>
      )}
      <Txt token="control" weight={600}>
        Where they stand
      </Txt>
      <BarRows rows={reach} max={career.items.length} />
      <ShareBar rows={reach} />
      <Txt token="control" weight={600}>
        Introduced per Congress
      </Txt>
      <CongressBars rows={congresses} onPick={(c) => nav.push(`/member/S000148?fp=${c}`)} />
      <Txt token="control" weight={600}>
        Introduced per month (118th)
      </Txt>
      {months.length ? <MonthBars months={months} /> : <Waiting what="the 118th" />}
    </Section>
  );
}

// ---------- group fingerprint panels (fixtures: the aggregate takes minutes to build) ----------

const AREAS = ['Health', 'Armed Forces and National Security', 'Taxation', 'Crime and Law Enforcement', 'Government Operations and Politics', 'Public Lands and Natural Resources', 'Education', 'Immigration'];
const FIX_ITEMS: FPItem[] = AREAS.flatMap((area, i) =>
  Array.from({ length: 60 - i * 6 }, (_, k) => ({ area, stage: k % 9 === 0 ? 'Law' : 'Committee', introduced: '2023-03-01', party: (['D', 'R', 'R', 'D', 'I'] as PartyKey[])[k % 5] }) as FPItem),
);

function GroupFixtures() {
  const nav = useNavigator();
  const tiles = useMemo(() => areaTiles(FIX_ITEMS, { split: true, scopeNote: 'this Congress’s' }), []);
  const rows = AREAS.map((a, i) => ({ key: a, label: a, left: 300 - i * 31, right: 260 - i * 17 }));
  const share = AREAS.map((a, i) => ({ key: a, label: a, value: 0.7 - i * 0.07, mark: 0.5 }));
  const sorted = Object.keys(STATE_GRID).map((_, i) => (i * 7) % 23);
  const stateTiles: StateTileData[] = Object.entries(STATE_GRID).map(([code, [col, row]], i) => ({
    code,
    col,
    row,
    value: i % 13 === 5 ? null : sorted[i],
    text: i % 13 === 5 ? undefined : String(sorted[i]),
    label: `${stateName(code)} (fixture)`,
    href: `/fingerprint/119?state=${code}`,
  }));
  return (
    <Section title="Group fingerprint panels (fixtures)">
      <Treemap tiles={tiles} selected={null} onPick={(k) => nav.push(`/fingerprint/119?area=${encodeURIComponent(k)}`)} height={260} label="Bills by policy area, fixture with party strips" />
      <Txt token="control" weight={600}>
        By party
      </Txt>
      <DivergingBars rows={rows} leftLabel="Democrats" rightLabel="Republicans" middleLabel="Policy area" leftColor={PARTY_COLOR.D} rightColor={PARTY_COLOR.R} caption="Fixture: bills by party" />
      <Txt token="control" weight={600}>
        Share of each area
      </Txt>
      <ShareBars rows={share} color={PARTY_COLOR.D} lineNote={HALF_LINE_NOTE} />
      <Txt token="control" weight={600}>
        By state
      </Txt>
      <StateTileMap tiles={stateTiles} aria-label="States" unit="bills per member" />
    </Section>
  );
}
