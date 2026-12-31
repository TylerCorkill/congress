import type * as G from '@congress/api/generated';
import { recordPages } from '../browse/record';
import { dateTime, DAY_MS, daysBetween, day, fmtDay, join, lc, legLabel, longDay, median, toT } from '../format';
import { houseVoteHref } from '../routes';
import type { SenateVoteList } from '../votes';
import { houseShares, voteOutcome, type VoteRow } from '../votes';
import type { PartyLinePoint } from '../views/votes';
import type { CalendarMeeting, CalendarProps, CalendarStrip, MarginBar, MarginVote, PartyPoint, RecordIssueBar } from './viz';
import { nominationStage } from '../browse/outcomes';
import { RECORD_SECTIONS, MARGINS_LEGEND } from './viz';
import type { DataTable, LegendItem, Tip } from './scene';

// The data behind the Browse collections' charts and the /votes charts, as plain values
// both apps draw: points, bars and strips with their tooltips (Tip data) and the web path
// each mark opens (href). The loading (pages, details, "map all") stays in each view.

// ---------- /votes: margins and the party-line map, coloured by chamber ----------

export const CHAMBER_COLOR = { Senate: 'var(--c-pass)', House: 'var(--c-house)' } as const;

/** The /votes party-line map's key: every dot is the text colour, so chambers differ by shape. */
export const CHAMBER_MAP_LEGEND: LegendItem[] = [
  { color: 'var(--text)', text: 'House' },
  { color: 'var(--text)', text: 'Senate', shape: 'ring' },
];
export const votesMapLabel = (n: number) =>
  `${n.toLocaleString()} roll calls by the share of Republicans (across) and Democrats (up) voting Yea; House votes are dots, Senate votes rings`;

/** A roll call's tooltip lines (the /votes charts). */
export const rollCallTip = (r: VoteRow): Tip => [
  { head: [{ b: `${r.chamber} roll call ${r.roll} · ${day(r.date)}` }] },
  { text: join(r.question, r.leg ? legLabel(r.leg[0], r.leg[1]) : r.issue) },
  { text: `${r.result}${r.yes != null ? ` · ${r.yes}–${r.no}` : ''}`, muted: true },
];

/** /votes' margin bars: one per roll call with a known tally. */
export const voteMarginBars = (known: VoteRow[]): MarginBar[] =>
  known.map((r) => ({ t: toT(r.date), margin: (r.yes || 0) - (r.no || 0), chamber: r.chamber, color: CHAMBER_COLOR[r.chamber], tip: [...rollCallTip(r), { hint: 'Click to open' }] }));

/** /votes' party-line map points (useVotesView's points), with the web path each opens. */
export const partyLinePoints = (data: PartyLinePoint[]): (PartyPoint & { href: string })[] =>
  data.map((p) => ({
    d: p.d,
    r: p.r,
    passed: p.passed,
    shape: p.row.chamber === 'Senate' ? ('ring' as const) : ('dot' as const),
    href: p.href,
    tip: [
      ...rollCallTip(p.row),
      { hint: 'Click to open' },
      {
        table: [
          ['var(--c-R)', 'Republicans', `${p.R[0]}–${p.R[1]}`, `${Math.round(p.r * 100)}% yea`],
          ['var(--c-D)', 'Democrats', `${p.D[0]}–${p.D[1]}`, `${Math.round(p.d * 100)}% yea`],
        ],
      },
    ],
  }));

// ---------- house-votes collection: party-line map ----------

type HouseVoteDetail = G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse;

/** One point per House roll call detail (deduplicated; quorum calls etc. left out). */
export function houseVotePoints(details: Iterable<HouseVoteDetail | null | undefined>): (PartyPoint & { href: string })[] {
  const seen = new Set<string>();
  const out: (PartyPoint & { href: string })[] = [];
  for (const d of details) {
    const v = d?.houseRollCallVote;
    if (!v) continue;
    const k = `${v.sessionNumber}-${v.rollCallNumber}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const { D, R, d: sd, r: sr } = houseShares(v.votePartyTotal);
    if (sd == null || sr == null) continue; // quorum calls etc.
    const leg = v.legislationType ? legLabel(v.legislationType, v.legislationNumber) : '';
    out.push({
      d: sd,
      r: sr,
      passed: voteOutcome(v.result) !== 'failed',
      color: voteOutcome(v.result) !== 'failed' ? 'var(--c-pass)' : 'var(--c-fail)',
      shape: 'solid',
      href: houseVoteHref(v.congress, v.sessionNumber, v.rollCallNumber),
      tip: [
        { head: [{ b: `Roll ${v.rollCallNumber} · ${dateTime(v.startDate)}` }] },
        { text: join(v.voteQuestion, leg) },
        { text: String(v.result ?? ''), muted: true },
        {
          table: [
            ['var(--c-R)', 'Republicans', `${R?.yeaTotal}–${R?.nayTotal}`, `${Math.round(sr * 100)}% yea`],
            ['var(--c-D)', 'Democrats', `${D?.yeaTotal}–${D?.nayTotal}`, `${Math.round(sd * 100)}% yea`],
          ],
        },
        { hint: 'Click to open' },
      ],
    });
  }
  return out;
}

// ---------- nominations: pipeline and Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

// The stages of "Where they stand", in the order that settles a tie: key, label and how the
// median wait ends ('' = none). The stage itself is the list rows' (browse/outcomes.ts), so a
// motion is never read as a confirmation; "Heard or reported" covers two of them.
export const NOM_STATUS = [
  ['confirmed', 'Confirmed', 'to confirm'],
  ['calendar', 'On the calendar', 'waiting'],
  ['committee', 'In committee', 'waiting'],
  ['returned', 'Returned', 'until returned'],
  ['withdrawn', 'Withdrawn', 'until withdrawn'],
  ['heard', 'Heard or reported', 'waiting'],
  ['rejected', 'Rejected', 'until rejected'],
  ['other', 'Other', ''],
] as const;
export type NomStatusKey = (typeof NOM_STATUS)[number][0];
export function nomStatusKey(n: NominationItem): NomStatusKey {
  const stage = nominationStage(n.latestAction?.text);
  return stage === 'hearing' || stage === 'reported' ? 'heard' : stage;
}

export type NomSplit = readonly [key: string, label: string, test: (n: NominationItem) => boolean];
/** The pipeline's groupings: All, Civilian, Military and the four busiest civilian organizations. */
export function nomSplits(all: NominationItem[]): NomSplit[] {
  const orgs: Record<string, number> = {};
  for (const n of all) if (!n.nominationType?.isMilitary && n.organization) orgs[n.organization] = (orgs[n.organization] || 0) + 1;
  const top = Object.entries(orgs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([o]): NomSplit => [`org:${o}`, o, (n) => n.organization === o]);
  return [['all', 'All', () => true], ['civ', 'Civilian', (n) => !n.nominationType?.isMilitary], ['mil', 'Military', (n) => !!n.nominationType?.isMilitary], ...top];
}

export type NomStage = { key: NomStatusKey; label: string; n: number; note: string; list: NominationItem[] };
/** The stages of a subset of nominations, largest first with "Other" last; "Rejected" and
 *  "Other" only when they have any. `today` is YYYY-MM-DD (Eastern). */
export function nomStages(subset: NominationItem[], today: string): NomStage[] {
  return NOM_STATUS.map(([key, label, wait]) => {
    const list = subset.filter((n) => nomStatusKey(n) === key);
    const end = (n: NominationItem) => (wait === 'waiting' ? today : n.latestAction?.actionDate);
    const m = wait ? median(list.filter((n) => n.receivedDate && end(n)).map((n) => daysBetween(n.receivedDate, end(n)))) : null;
    return { key, label, n: list.length, list, note: m == null ? '' : `median ${m.toLocaleString()} day${m === 1 ? '' : 's'} ${wait}` };
  })
    .filter((r) => r.n || (r.key !== 'rejected' && r.key !== 'other'))
    .sort((a, b) => Number(a.key === 'other') - Number(b.key === 'other') || b.n - a.n);
}

/** The stages as a table: the bar list's numbers. */
export const nomStagesTable = (stages: NomStage[]): DataTable => ({
  caption: 'Nominations by where they stand',
  columns: ['Stage', 'Nominations', 'Median wait'],
  rows: stages.map((r) => [r.label, r.n, r.note.replace(/^median /, '') || '—']),
  numeric: [false, true, false],
});

/** Senate cloture and confirmation votes on nominations, from the session vote lists. */
export function nominationVotes(lists: (SenateVoteList | undefined)[], congress: number): (MarginVote & { href: string })[] {
  return lists
    .flatMap((l) => l?.votes || [])
    .filter((v) => /PN\d/.test(v.issue) && /cloture|nomination/i.test(v.question) && v.date)
    .map((v) => {
      const kind = /cloture/i.test(v.question) ? ('cloture' as const) : ('confirm' as const);
      const id = v.issue.match(/PN(\d+(?:-\d+)?)/)![1];
      return {
        t: toT(v.date),
        margin: v.yeas - v.nays,
        kind,
        passed: /agreed|confirmed/i.test(v.result),
        href: `/nomination/${congress}/${id}`,
        tip: [
          { head: [{ b: v.title || v.issue }] },
          // which kind of vote: a failed one's cross doesn't show it
          { text: MARGINS_LEGEND[kind === 'cloture' ? 1 : 0]!.text },
          { text: `${fmtDay(toT(v.date))}, Senate roll call ${v.roll}` },
          { text: `${v.yeas}–${v.nays} · ${v.result}` },
          { hint: `Click to open ${v.issue}` },
        ],
      };
    });
}

/** The margins chart's summary: confirmation votes, their median margin and how many were close. */
export function marginsSummary(votes: MarginVote[]) {
  const conf = votes.filter((v) => v.kind === 'confirm');
  return { confirmations: conf.length, median: median(conf.map((v) => v.margin)), close: conf.filter((v) => Math.abs(v.margin) <= 10).length };
}

// ---------- committee meetings: calendar ----------

type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;
export type CalMeeting = { date: string; title?: string; chamber: string; status?: string; committees: string; href: string };

const etDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** Meeting details as calendar meetings, by event ID. */
export function calMeetings(details: Iterable<MeetingDetail | null | undefined>) {
  const map = new Map<string, CalMeeting>();
  for (const d of details) {
    const m = d?.committeeMeeting;
    if (!m?.eventId || map.has(String(m.eventId))) continue;
    map.set(String(m.eventId), {
      date: String(m.date || ''),
      title: m.title,
      chamber: String(m.chamber || ''),
      status: m.meetingStatus,
      committees: (m.committees || []).map((c) => c.name).filter(Boolean).join(', '),
      href: `/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`,
    });
  }
  return map;
}

// Joint meetings (the Helsinki Commission) come with the chamber "NoChamber".
const chamberName = (chamber: string) => (chamber === 'NoChamber' ? 'Joint' : chamber);
const chamberRank = (name: string) => (name === 'House' ? 0 : name === 'Senate' ? 1 : 2);

/** The calendar's window (16 weeks: 13 past ones, this one and 2 ahead, Mondays first), its
 *  strips (one per chamber: House, Senate, then Joint; canceled and postponed meetings left
 *  out) and what's coming up. */
export function meetingCalendar(meetings: Iterable<CalMeeting>, todayIso: string, now: number) {
  const today = toT(todayIso);
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = 16;
  const start = monday - 13 * 7 * DAY_MS;
  const live = [...meetings].filter((m) => m.date && !/cancel|postpone/i.test(m.status || ''));
  const chambers = [...new Set(live.map((m) => chamberName(m.chamber)))].sort((a, b) => chamberRank(a) - chamberRank(b) || a.localeCompare(b));
  const strips: CalendarStrip<CalMeeting>[] = chambers.map((name) => {
    const days = new Map<number, CalMeeting[]>();
    for (const m of live.filter((x) => chamberName(x.chamber) === name)) {
      const t = toT(etDay(m.date));
      if (!days.has(t)) days.set(t, []);
      days.get(t)!.push(m);
    }
    return { name, days };
  });
  const upcoming = live
    .filter((m) => Date.parse(m.date) >= now - 3 * 3600e3)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, 6);
  return { today, start, weeks, strips, upcoming };
}

// The calendar as a grid of days (MeetingCalendar in @congress/ui draws it, on both apps).

/** The least meetings a day has for each of the five shades (scale-1 to 5). */
const CALENDAR_CUTS = [0, 1, 3, 6, 10];
const calendarStep = (n: number) => CALENDAR_CUTS.filter((c) => n >= c).length - 1;
/** The calendar's key: each shade's range of meetings in a day. */
export const CALENDAR_RANGES: string[] = CALENDAR_CUTS.map((low, i) => {
  const high = i + 1 < CALENDAR_CUTS.length ? CALENDAR_CUTS[i + 1] - 1 : null;
  return high == null ? `${low} or more` : high === low ? `${low}` : `${low} to ${high}`;
});
export const NO_MEETINGS = 'No meetings in these weeks.';

const enDay = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const meetingCount = (n: number) => `${n.toLocaleString('en-US')} meeting${n === 1 ? '' : 's'}`;

export type CalendarDay<M> = {
  t: number;
  /** Column (0 = the first week) and row (0 = Monday). */
  week: number;
  row: number;
  list: M[];
  /** The shade, 0 (scale-1) to 4 (scale-5). */
  step: number;
  today: boolean;
  /** "House, Tuesday, December 8, 4 meetings", then ", today" on today. */
  label: string;
};
export type CalendarBlock<M> = { name: string; total: number; totalText: string; days: CalendarDay<M>[] };

/** The calendar's blocks, one per strip (a Joint block only with meetings in the window),
 *  each with every day of the window, week by week; and the months over the columns. */
export function calendarGrid<M extends CalendarMeeting>({ strips, start, weeks, today }: CalendarProps<M>) {
  const at = (week: number, row: number) => start + (week * 7 + row) * DAY_MS;
  // a month is named over the first week that starts in it, and over the first column
  const month = (week: number) => new Date(at(week, 0)).getUTCMonth();
  const firsts = Array.from({ length: weeks }, (_, w) => w).filter((w) => w === 0 || month(w) !== month(w - 1));
  // the first column's month is partial: drop its name when the next one is right beside it
  if (firsts.length > 1 && firsts[1] < 2) firsts.shift();
  const months = firsts.map((week, i) => ({ week, span: (firsts[i + 1] ?? weeks) - week, label: enDay(at(week, 0), { month: 'short' }) }));
  const blocks: CalendarBlock<M>[] = strips.map(({ name, days }) => {
    const cells = Array.from({ length: weeks * 7 }, (_, i) => {
      const week = Math.floor(i / 7);
      const row = i % 7;
      const t = at(week, row);
      const list = days.get(t) ?? [];
      const label = `${name}, ${enDay(t, { weekday: 'long', month: 'long', day: 'numeric' })}, ${list.length ? meetingCount(list.length) : 'no meetings'}${t === today ? ', today' : ''}`;
      return { t, week, row, list, step: calendarStep(list.length), today: t === today, label };
    });
    const total = cells.reduce((n, d) => n + d.list.length, 0);
    return { name, total, totalText: meetingCount(total), days: cells };
  });
  return { months, blocks: blocks.filter((b) => b.name !== 'Joint' || b.total > 0) };
}

/** The grid's days with meetings, as a table (in place of the calendar, or beside it). */
export function meetingCalendarTable<M extends CalendarMeeting>(cal: CalendarProps<M>): DataTable {
  return {
    caption: 'Committee meetings per day (days with meetings)',
    columns: ['Chamber', 'Day', 'Meetings'],
    rows: calendarGrid(cal).blocks.flatMap((b) => b.days.filter((d) => d.list.length).map((d) => [b.name, fmtDay(d.t), d.list.length])),
    numeric: [false, false, true],
  };
}

export type CalendarArrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

/** Where an arrow key goes from a day with meetings, among a block's days with meetings:
 *  left and right to the nearest such week that way (the same weekday, else the nearest),
 *  up and down within the week. Empty days are skipped; at an edge it stays. */
export function calendarMove<D extends { week: number; row: number }>(days: D[], from: D, key: CalendarArrow): D {
  const back = key === 'ArrowLeft' || key === 'ArrowUp';
  const [along, across] = key === 'ArrowLeft' || key === 'ArrowRight' ? (['week', 'row'] as const) : (['row', 'week'] as const);
  const ahead = days.filter((d) => (back ? d[along] < from[along] : d[along] > from[along]) && (along === 'week' || d.week === from.week));
  return ahead.sort((a, b) => Math.abs(a[along] - from[along]) - Math.abs(b[along] - from[along]) || Math.abs(a[across] - from[across]) - Math.abs(b[across] - from[across]))[0] ?? from;
}

/** The day a block's one tab stop starts on: the chosen one, else the latest with meetings
 *  up to today, else the first ahead. None without meetings. */
export function calendarStop<M>(days: CalendarDay<M>[], today: number, chosen?: number): number | undefined {
  const full = days.filter((d) => d.list.length);
  return (full.find((d) => d.t === chosen) ?? full.filter((d) => d.t <= today).at(-1) ?? full[0])?.t;
}

// ---------- daily Congressional Record: pages per issue ----------

type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;

/** One bar per issue, oldest first, with the web path of the issue. */
export function recordIssues(details: Iterable<IssueDetail | null | undefined>) {
  const issues = new Map<string, { date: string; href: string; bar: RecordIssueBar }>();
  for (const d of details) {
    const r = d?.issue;
    if (!r) continue;
    const pages = recordPages(r);
    const date = String(r.issueDate).slice(0, 10);
    issues.set(`${r.volumeNumber}-${r.issueNumber}`, {
      date,
      href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
      bar: {
        label: `No. ${r.issueNumber}`,
        short: new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        date,
        pages,
        tip: [
          { head: [{ b: longDay(r.issueDate) }] },
          { text: `Vol. ${r.volumeNumber}, No. ${r.issueNumber}` },
          // a dot only for the two sections the columns draw
          { table: RECORD_SECTIONS.map(([k, n, c], i) => [i < 2 ? c : null, n, pages[k] || 0]) },
          { hint: 'Click to open the issue' },
        ],
      },
    });
  }
  return [...issues.values()].sort((a, b) => a.date.localeCompare(b.date));
}
