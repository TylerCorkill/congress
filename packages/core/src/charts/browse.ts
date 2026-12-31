import type * as G from '@congress/api/generated';
import { recordPages } from '../browse/record';
import { dateTime, DAY_MS, daysBetween, day, fmtDay, join, lc, legLabel, longDay, median, toT } from '../format';
import { houseVoteHref } from '../routes';
import type { SenateVoteList } from '../votes';
import { houseShares, voteOutcome, type VoteRow } from '../votes';
import type { PartyLinePoint } from '../views/votes';
import type { CalendarStrip, MarginBar, MarginVote, PartyPoint, RecordIssueBar } from './viz';
import { RECORD_SECTIONS } from './viz';
import type { LegendItem, Tip } from './scene';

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

// Stages in pipeline order: key, label, color (only Confirmed stands out), how the wait is described.
export const NOM_STATUS: [key: string, label: string, color: string, wait: string][] = [
  ['committee', 'In committee', 'var(--mark)', 'waiting'],
  ['hearing', 'Hearing held', 'var(--mark)', 'waiting'],
  ['calendar', 'Reported, awaiting floor', 'var(--mark)', 'waiting'],
  ['confirmed', 'Confirmed', 'var(--text)', 'to confirm'],
  ['withdrawn', 'Withdrawn', 'var(--mark)', 'until withdrawn'],
  ['returned', 'Returned to the President', 'var(--mark)', 'until returned'],
  ['rejected', 'Rejected', 'var(--mark)', 'until rejected'],
];
export function nomStatusKey(n: NominationItem) {
  const t = n.latestAction?.text || '';
  if (/confirmed/i.test(t)) return 'confirmed';
  if (/withdraw/i.test(t)) return 'withdrawn';
  if (/returned to the president/i.test(t)) return 'returned';
  if (/rejected|failed/i.test(t)) return 'rejected';
  if (/reported|placed on .*calendar|discharged/i.test(t)) return 'calendar';
  if (/hearings? held/i.test(t)) return 'hearing';
  return 'committee';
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

export type NomStage = { key: string; label: string; n: number; color: string; note: string; list: NominationItem[]; share: number };
/** The pipeline's stages for a subset of nominations; `today` is YYYY-MM-DD (Eastern). */
export function nomStages(subset: NominationItem[], today: string): NomStage[] {
  const stages = NOM_STATUS.map(([key, lbl, color, waitWord]) => {
    const list = subset.filter((n) => nomStatusKey(n) === key);
    const end = (n: NominationItem) => (waitWord === 'waiting' ? today : n.latestAction?.actionDate);
    const m = median(list.filter((n) => n.receivedDate && end(n)).map((n) => daysBetween(n.receivedDate, end(n))));
    return { key, label: lbl, n: list.length, color, list, share: 0, note: m == null ? '' : `median ${m.toLocaleString()} day${m === 1 ? '' : 's'} ${waitWord}` };
  }).filter((r) => r.n || ['committee', 'confirmed'].includes(r.key));
  const sum = stages.reduce((a, r) => a + r.n, 0) || 1;
  for (const st of stages) st.share = st.n / sum;
  return stages;
}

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
          { text: `${fmtDay(toT(v.date))} · Senate roll call ${v.roll}` },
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

/** The calendar's window (16 weeks to the end of this one, Mondays first), its strips (one
 *  per chamber, House first; canceled and postponed meetings left out) and what's coming up. */
export function meetingCalendar(meetings: Iterable<CalMeeting>, todayIso: string, now: number) {
  const today = toT(todayIso);
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = 16;
  const start = monday - 13 * 7 * DAY_MS;
  const live = [...meetings].filter((m) => m.date && !/cancel|postpone/i.test(m.status || ''));
  const chambers = [...new Set(live.map((m) => m.chamber))].sort((a, b) => (a === 'House' ? -1 : b === 'House' ? 1 : a.localeCompare(b)));
  const strips: CalendarStrip<CalMeeting>[] = chambers.map((name) => {
    const days = new Map<number, CalMeeting[]>();
    for (const m of live.filter((x) => x.chamber === name)) {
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

// ---------- daily Congressional Record: pages per issue ----------

type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;

/** One bar per issue, oldest first, with the web path of the issue. */
export function recordIssues(details: Iterable<IssueDetail | null | undefined>) {
  const issues = new Map<string, { date: string; href: string; bar: RecordIssueBar }>();
  for (const d of details) {
    const r = d?.issue;
    if (!r) continue;
    const pages = recordPages(r);
    const total = Object.values(pages).reduce((a, b) => a + b, 0);
    const date = String(r.issueDate).slice(0, 10);
    issues.set(`${r.volumeNumber}-${r.issueNumber}`, {
      date,
      href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
      bar: {
        label: `No. ${r.issueNumber}`,
        short: new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        pages,
        tip: [
          { head: [{ b: longDay(r.issueDate) }] },
          { text: `Vol. ${r.volumeNumber}, No. ${r.issueNumber} · ${total} pages` },
          { table: RECORD_SECTIONS.filter(([k]) => pages[k]).map(([k, n, c]) => [c, n, pages[k]]) },
          { hint: 'Click to open the issue' },
        ],
      },
    });
  }
  return [...issues.values()].sort((a, b) => a.date.localeCompare(b.date));
}
