'use client';

import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { calMeetings, houseVotePoints, marginsSummary, meetingCalendar, nominationVotes, nomSplits, nomStages, nomStagesTable, recordIssues, type CalMeeting } from '../charts/browse';
import { allPages, pool, toError, useAsync, useNow, useThrottled } from '../fetching';
import { congressStart, fmtDay, join, lc, ordinal, PAGE_SIZE, todayIso } from '../format';
import { useAppDispatch, useDemoKey, useGetSenateVoteListQuery } from '../store';
import { meetingRow } from './collections';
import { run, sub0 } from './details';
import { recordOf } from './rows';

// The data side of the charts above a Browse collection's list (the web draws them in
// apps/web/components/browse/viz, native in apps/mobile/src/screens/browse/viz.tsx). Each
// gets the rows' detail records the list already fetches (`details`), and some can swap
// the list for a subset they loaded (`showItems`); `clearSignal` changes when the list
// asks a chart to unpick.

export type VizProps<T, D> = {
  congress: number;
  sub: string;
  total: number;
  items: T[];
  details: Map<string, D | null>;
  showItems: (subset: T[] | null, note?: string) => void;
  clearSignal: number;
  /** Where the list's page starts: 0 on the newest. */
  offset?: number;
};

// ---------- House roll calls: party-line map ----------

type HouseVoteDetail = G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse;

export function useHouseVotesViz({ congress, sub, total, details }: Pick<VizProps<unknown, HouseVoteDetail>, 'congress' | 'sub' | 'total' | 'details'>) {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const [extra, setExtra] = useState<Map<string, HouseVoteDetail>>(new Map());
  const [loadingAll, setLoadingAll] = useState<'idle' | 'loading' | 'done'>('idle');
  const all = useThrottled(useMemo(() => [...details.values(), ...extra.values()], [details, extra]));
  const points = useMemo(() => houseVotePoints(all), [all]);

  const mapAll = async () => {
    setLoadingAll('loading');
    const s = Number(sub) as 1 | 2;
    const list = await allPages(
      (offset, limit) =>
        run<G.GetHouseVotesByCongressApiResponse>(
          dispatch,
          sub
            ? api.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: s, offset, limit }, sub0)
            : api.endpoints.getHouseVotesByCongress.initiate({ congress, offset, limit }, sub0),
        ),
      (r) => r.houseRollCallVotes,
      { maxPages: 12 },
    );
    await pool(list, 6, async (v) => {
      const d = await run<HouseVoteDetail>(
        dispatch,
        api.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress, session: Number(v.sessionNumber) as 1 | 2, voteNumber: Number(v.rollCallNumber) }, sub0),
      );
      setExtra((m) => new Map(m).set(`${v.sessionNumber}-${v.rollCallNumber}`, d));
    });
    setLoadingAll('done');
  };

  return {
    demoKey,
    points,
    title: 'Party-line map',
    blurb:
      'Each dot is a roll call, placed by the share of voting Democrats and Republicans who voted Yea. Consensus votes sit top right; party-line votes in the opposite corners. Click a dot to open it.',
    label: 'Each House roll call by the share of Democrats and Republicans voting Yea',
    status: demoKey ? '' : `${points.length.toLocaleString()} of ${total.toLocaleString()} mapped`,
    /** "Map all N votes": one request per roll call. */
    canMapAll: !demoKey && total > PAGE_SIZE && loadingAll !== 'done',
    mapping: loadingAll === 'loading',
    mapLabel: loadingAll === 'loading' ? 'Loading…' : `Map all ${total.toLocaleString()} votes`,
    mapAll,
  };
}

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

/** The stages chart's heading, which shows with the demo key too (the chart doesn't load). */
export const NOMINATION_PIPELINE = {
  title: 'Where they stand',
  blurb: 'Every nomination in this Congress by its latest action; waits run from the day the Senate received it. Choose a stage to list those nominations.',
};

export function useNominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<NominationItem, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const dispatch = useAppDispatch();
  const now = useNow();
  const [loaded, setLoaded] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const q = useAsync(
    (signal) =>
      allPages(
        async (offset, limit) => {
          const r = await run<G.GetNominationsByCongressApiResponse>(dispatch, api.endpoints.getNominationsByCongress.initiate({ congress, offset, limit }, sub0));
          setLoaded(offset + (r.nominations?.length || 0));
          return r;
        },
        (r) => r.nominations,
        { maxPages: 20, signal },
      ),
    [congress],
    true,
    attempt,
  );
  const [split, setSplit] = useState('all');
  const [picked, setPicked] = useState<string | null>(null);
  // The list's "Show this page instead" bumps clearSignal: unpick.
  const [signal, setSignal] = useState(clearSignal);
  if (signal !== clearSignal) {
    setSignal(clearSignal);
    setPicked(null);
  }

  const all = useMemo(() => q.data || [], [q.data]);
  const splits = useMemo(() => nomSplits(all), [all]);
  const current = splits.find(([k]) => k === split) || splits[0];
  const subset = all.filter(current[2]);
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const stages = nomStages(subset, today);

  const clear = () => {
    setPicked(null);
    showItems(null);
  };
  return {
    q,
    ...NOMINATION_PIPELINE,
    legend: q.loading ? `Loaded ${loaded.toLocaleString()} of ${total.toLocaleString()}` : `${subset.length.toLocaleString()} nominations`,
    loadingMsg: `Loading ${total.toLocaleString()} nominations…`,
    /** Loaded, and there are none; '' otherwise. */
    empty: !q.loading && !q.error && !all.length ? 'No nominations in this Congress yet.' : '',
    /** "Try again" after a failed load. */
    retry: () => setAttempt((a) => a + 1),
    splits: splits.map(([k, n]) => [k, n] as [string, string]),
    split: current[0],
    setSplit: (k: string) => {
      setSplit(k);
      clear();
    },
    stages,
    /** The stages as BarList items: one with nothing in it can't be chosen. */
    bars: stages.map((r) => ({ id: r.key, label: r.label, value: r.n, note: r.note, disabled: !r.n })),
    table: () => nomStagesTable(stages),
    picked,
    /** Pick a stage (the list shows its nominations) or unpick it; true when it picked. */
    pick: (k: string) => {
      if (picked === k) {
        clear();
        return false;
      }
      setPicked(k);
      const r = stages.find((x) => x.key === k)!;
      showItems(
        [...r.list].sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate))),
        `${r.n.toLocaleString()} ${r.label.toLowerCase()}, ${current[1]}`,
      );
      return true;
    },
  };
}

const counted = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

export function useNominationMargins({ congress }: { congress: number }) {
  const now = useNow();
  const s1 = useGetSenateVoteListQuery({ congress, session: 1 });
  const s2 = useGetSenateVoteListQuery({ congress, session: 2 });
  // The second session starts a year after the Congress does: until then its list isn't
  // missing, whatever the request says.
  const started = now >= Date.UTC(new Date(congressStart(congress)).getUTCFullYear() + 1, 0, 3);
  const sessions = [
    { q: s1, name: 'first' },
    ...(started ? [{ q: s2, name: 'second' }] : []),
  ];
  const failed = sessions.filter(({ q }) => q.error && !q.data);
  const error = failed.length === sessions.length ? failed[0].q.error : null;
  const fetching = s1.isFetching || s2.isFetching;
  const votes = useMemo(() => nominationVotes([s1.data, s2.data], congress), [s1.data, s2.data, congress]);
  // With nothing to draw a retry is a load again: neither the old error nor "no votes" while it runs.
  const loading = s1.isLoading || s2.isLoading || (!votes.length && fetching);
  const { confirmations, median, close } = marginsSummary(votes);
  return {
    title: 'How close were the votes?',
    blurb: 'Each mark is a Senate vote on a nominee, placed by date and by yes votes minus no votes. Choose one to open the nomination.',
    loading,
    votes,
    count: counted(votes.length, 'vote'),
    summary:
      median == null
        ? ''
        : [
            `${counted(confirmations, 'confirmation vote')}.`,
            `The median margin was ${median > 0 ? '+' : ''}${median}.`,
            close ? `${close.toLocaleString()} ${close === 1 ? 'was' : 'were'} decided by 10 votes or fewer.` : 'None were decided by 10 votes or fewer.',
          ].join(' '),
    /** Every session so far failed. */
    error,
    /** One session failed: which one is missing; '' otherwise. */
    missing: !error && failed.length ? `Votes from the ${failed[0].name} session didn’t load.` : '',
    retrying: fetching,
    /** "Try again" after either. */
    retry: () => {
      for (const { q } of failed) void q.refetch();
    },
    empty: `No Senate votes on nominations found for the ${ordinal(congress)} Congress.`,
    start: congressStart(congress),
    end: Math.min(now, congressStart(congress + 1)),
  };
}

// ---------- committee meetings: calendar heatmap ----------

type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];

// A loaded meeting as the Meetings list's row (meetingRow), its date beside its time.
function meetingRecords(details: Iterable<MeetingDetail | null | undefined>) {
  const records = new Map<string, ReturnType<typeof recordOf>>();
  for (const d of details) {
    const m = d?.committeeMeeting;
    if (!m?.eventId) continue;
    const r = meetingRow(m as MeetingItem, d);
    if (!r.href) continue;
    records.set(r.href, { ...recordOf({ k: r.href, r, pending: false }), number: [r.num, r.date].filter(Boolean).join(', '), testID: '' });
  }
  return records;
}

const meetingCount = (n: number) => `${n.toLocaleString()} meeting${n === 1 ? '' : 's'}`;

export function useMeetingsViz({ congress, sub, details, items = [] }: Pick<VizProps<MeetingItem, MeetingDetail>, 'congress' | 'sub' | 'details'> & { items?: MeetingItem[] }) {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const now = useNow();
  const [extra, setExtra] = useState<Map<string, MeetingDetail>>(new Map());
  const [fill, setFill] = useState<'idle' | 'loading' | 'done'>('idle');
  const [fillError, setFillError] = useState<Error | null>(null);
  const [picked, setPickedDay] = useState<{ t: number; strip: string } | null>(null);
  const latest = useMemo(() => [...details.values(), ...extra.values()], [details, extra]);
  const all = useThrottled(latest);
  const meetings = useMemo(() => calMeetings(all), [all]);
  const records = useMemo(() => meetingRecords(all), [all]);
  const cal = meetingCalendar(meetings.values(), todayIso(), now);
  const rows = (list: CalMeeting[]) => list.map((m) => records.get(m.href)!);

  const fillIn = async () => {
    setFill('loading');
    setFillError(null);
    let failed = 0;
    let error: Error | null = null;
    const list = await allPages(
      (offset, limit) =>
        run<G.GetCommitteeMeetingsByCongressApiResponse>(
          dispatch,
          sub
            ? api.endpoints.getCommitteeMeetingsByCongressAndChamber.initiate({ congress, chamber: sub as 'house', offset, limit }, sub0)
            : api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit }, sub0),
        ),
      (r) => r.committeeMeetings,
      { maxPages: 2 },
    ).catch((e) => {
      error = toError(e);
      return [];
    });
    await pool(
      list.filter((m) => !meetings.has(String(m.eventId))),
      6,
      async (m) => {
        try {
          const d = await run<MeetingDetail>(
            dispatch,
            api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: lc(m.chamber) as 'house', eventId: String(m.eventId) }, sub0),
          );
          setExtra((x) => new Map(x).set(String(m.eventId), d));
        } catch {
          failed++;
        }
      },
    );
    if (failed) error = new Error(`${meetingCount(failed)} didn’t load.`);
    setFillError(error);
    setFill(error ? 'idle' : 'done');
  };

  const day = picked && cal.strips.find((s) => s.name === picked.strip)?.days.get(picked.t);
  const pickedList = rows([...(day ?? [])].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)));
  const pickedTitle = picked ? `${picked.strip}, ${fmtDay(picked.t)}` : '';
  const count = `${meetingCount(meetings.size)} loaded`;
  // Meetings still on their way: a row's record, or one not yet counted in.
  const waiting = !cal.strips.length && (all !== latest || items.some((m) => !details.has(String(m.eventId))));

  return {
    demoKey,
    title: 'Committee calendar',
    blurb: 'Meetings per day in each chamber, without canceled or postponed ones. It covers only the meetings loaded so far.',
    count,
    /** The count once a fill has finished, to be read out. */
    announce: fill === 'done' ? count : '',
    canFill: fill !== 'done',
    filling: fill === 'loading',
    fillLabel: fill === 'loading' ? 'Loading…' : 'Fill in the calendar',
    fillHint: 'Loads the 500 most recently updated meetings.',
    fillIn,
    /** Something didn't load: the list to fill in from, or some meetings; `fillIn` tries again. */
    fillError: fillError as Error | null,
    ...cal,
    waiting,
    /** Said in place of the calendar, and of "Coming up", when there is nothing to show. */
    none: 'No meetings loaded for this Congress.',
    noneUpcoming: 'No upcoming meetings among those loaded.',
    upcoming: rows(cal.upcoming),
    picked,
    setPicked: (p: { t: number; strip: string }) => setPickedDay({ t: p.t, strip: p.strip }),
    pickedTitle,
    pickedList,
    /** The chosen day and how many it has, to be read out. */
    pickedAnnounce: picked ? `${pickedTitle}, ${meetingCount(pickedList.length)}` : '',
  };
}

// ---------- Congressional Record: pages per issue ----------

type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;

/** Counts the issues drawn so far, and says no count while there are none. */
const recordTitle = (n: number, earlier: boolean) => {
  if (earlier) return n ? `Pages in ${n} earlier issue${n === 1 ? '' : 's'}` : 'Pages in earlier issues';
  return n === 1 ? 'Pages in the last issue' : n ? `Pages in the last ${n} issues` : 'Pages in recent issues';
};

export function useRecordViz({ details, offset = 0 }: Pick<VizProps<unknown, IssueDetail>, 'details' | 'offset'>) {
  const list = useThrottled(useMemo(() => recordIssues(details.values()), [details]));
  const bars = useMemo(() => list.map((x) => x.bar), [list]);
  return {
    title: recordTitle(bars.length, offset > 0),
    blurb: 'Senate and House pages in each issue. Extensions of Remarks and the Daily Digest are in the table. Choose a column to open the issue.',
    list,
    bars,
  };
}
