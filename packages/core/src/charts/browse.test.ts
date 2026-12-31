import { describe, expect, test } from '@jest/globals';
import { DAY_MS, fmtDay, toT } from '../format';
import type { PartyLinePoint } from '../views/votes';
import type { SenateVoteList, VoteRow } from '../votes';
import {
  calMeetings,
  CHAMBER_COLOR,
  CHAMBER_MAP_LEGEND,
  votesMapLabel,
  houseVotePoints,
  marginsSummary,
  CALENDAR_RANGES,
  calendarGrid,
  calendarMove,
  calendarStop,
  meetingCalendar,
  meetingCalendarTable,
  nominationVotes,
  nomSplits,
  nomStages,
  nomStagesTable,
  nomStatusKey,
  partyLinePoints,
  recordIssues,
  rollCallTip,
  voteMarginBars,
  type CalMeeting,
} from './browse';

// Loosely typed inputs: these functions read a handful of fields of large generated types.
const cast = <T>(v: unknown) => v as T;
type Args<F> = F extends (...a: infer A) => unknown ? A : never;

const row = (o: Partial<VoteRow> = {}): VoteRow => ({ chamber: 'House', congress: 119, session: 1, roll: 5, date: '2025-01-06', question: 'On Passage', issue: '', title: '', result: 'Passed', ...o });

describe('rollCallTip / voteMarginBars / partyLinePoints', () => {
  test('tip lines: legislation, issue fallback, tally', () => {
    const tip = rollCallTip(row({ leg: ['hr', '1'], yes: 218, no: 210 }));
    expect(tip).toEqual([{ head: [{ b: 'House roll call 5 · Jan 6, 2025' }] }, { text: 'On Passage · H.R. 1' }, { text: 'Passed · 218–210', muted: true }]);
    expect(rollCallTip(row({ chamber: 'Senate', issue: 'PN12' }))[1]).toEqual({ text: 'On Passage · PN12' });
    expect(rollCallTip(row())[2]).toEqual({ text: 'Passed', muted: true });
  });
  test('margin bars', () => {
    const bars = voteMarginBars([row({ yes: 10, no: 4 }), row({ chamber: 'Senate' })]);
    expect(bars.map((b) => [b.margin, b.color, b.t])).toEqual([
      [6, CHAMBER_COLOR.House, Date.UTC(2025, 0, 6)],
      [0, CHAMBER_COLOR.Senate, Date.UTC(2025, 0, 6)],
    ]);
    expect(bars[0].tip[3]).toEqual({ hint: 'Click to open' });
  });
  test('party-line points', () => {
    const p: PartyLinePoint = { row: row({ chamber: 'Senate' }), d: 0.96, r: 0.04, passed: true, href: '/x', D: [48, 2], R: [2, 48] };
    const [pt] = partyLinePoints([p]);
    expect(pt).toMatchObject({ d: 0.96, r: 0.04, passed: true, shape: 'ring', href: '/x' });
    expect(pt.tip[3]).toEqual({ hint: 'Click to open' });
    expect(pt.tip[4]).toEqual({
      table: [
        ['var(--c-R)', 'Republicans', '2–48', '4% yea'],
        ['var(--c-D)', 'Democrats', '48–2', '96% yea'],
      ],
    });
  });
});

describe('houseVotePoints', () => {
  const vote = (o: Record<string, unknown> = {}) => ({
    houseRollCallVote: {
      congress: 119,
      sessionNumber: 1,
      rollCallNumber: 7,
      startDate: '2025-01-06T20:30:00Z',
      voteQuestion: 'On Motion',
      result: 'Passed',
      legislationType: 'HR',
      legislationNumber: '12',
      votePartyTotal: [
        { party: { type: 'D' }, yeaTotal: 200, nayTotal: 10 },
        { voteParty: 'R', yeaTotal: 5, nayTotal: 205 },
      ],
      ...o,
    },
  });
  test('skips missing, duplicate and quorum calls', () => {
    const details = [
      cast<Args<typeof houseVotePoints>[0] extends Iterable<infer D> ? D : never>(vote()),
      null,
      undefined,
      cast<never>({}),
      cast<never>(vote()), // duplicate session-roll
      cast<never>(vote({ rollCallNumber: 8, votePartyTotal: [] })), // quorum call
      cast<never>(vote({ rollCallNumber: 9, result: 'Failed', legislationType: undefined })),
    ];
    const pts = houseVotePoints(details);
    expect(pts).toHaveLength(2);
    expect(pts[0]).toMatchObject({ d: 200 / 210, r: 5 / 210, passed: true, href: '/house-vote/119/1/7' });
    expect(pts[0].tip[0]).toEqual({ head: [{ b: expect.stringMatching(/^Roll 7 · Jan 6, 2025, 3:30 PM ET$/) }] });
    expect(pts[0].tip[1]).toEqual({ text: 'On Motion · H.R. 12' });
    expect(pts[0].tip[3]).toEqual({
      table: [
        ['var(--c-R)', 'Republicans', '5–205', '2% yea'],
        ['var(--c-D)', 'Democrats', '200–10', '95% yea'],
      ],
    });
    expect(pts[1]).toMatchObject({ passed: false, href: '/house-vote/119/1/9' });
    expect(pts[1].tip[1]).toEqual({ text: 'On Motion' });
  });
  test('missing result text and an empty list', () => {
    const [p] = houseVotePoints([cast<never>(vote({ result: undefined }))]);
    expect(p.tip[2]).toEqual({ text: '', muted: true });
    expect(p.passed).toBe(true);
    expect(houseVotePoints([])).toEqual([]);
  });
});

describe('nominations', () => {
  const nom = (o: Record<string, unknown> = {}) => cast<Parameters<typeof nomSplits>[0][number]>({ ...o });
  const act = (text: string, actionDate?: string) => ({ latestAction: { text, actionDate } });

  // Real action texts, one per rule.
  test.each([
    ['Confirmed by the Senate by Yea-Nay Vote. 52 - 46. Record Vote Number: 274.', 'confirmed'],
    ['Received message of withdrawal of nomination from the President.', 'withdrawn'],
    ['Returned to the President under the provisions of Senate Rule XXXI, paragraph 6, of the Standing Rules of the Senate.', 'returned'],
    ['Nomination rejected by the Senate by Yea-Nay Vote. 49 - 50.', 'rejected'],
    ['Placed on Senate Executive Calendar. Calendar No. 1.', 'calendar'], // PN1478's form
    ['By unanimous consent agreement, vote to be determined.', 'calendar'],
    ['Received in the Senate and referred sequentially to the Committee on Armed Services; when reported by the Committee, to the Committee on Homeland Security and Governmental Affairs.', 'committee'],
    ['Committee on Foreign Relations. Hearings held.', 'heard'],
    ['Committee on the Judiciary. Reported by Senator Grassley without printed report.', 'heard'],
    ['Committee on Armed Services. Discharged by Unanimous Consent.', 'heard'],
    ['Received in the Senate and referred to the Committee on Foreign Relations.', 'committee'],
    ['', 'committee'],
    // PN11-22: a motion after the confirmation, which is not read as one.
    ['Motion by Senator Thune to reconsider tabled in Senate by Yea-Nay Vote. 52 - 47.', 'other'],
  ])('%s -> %s', (text, key) => expect(nomStatusKey(nom(act(text)))).toBe(key));
  test('no latest action', () => expect(nomStatusKey(nom())).toBe('committee'));
  test('a failed cloture vote or motion is not a rejection', () => {
    for (const text of ['Cloture on the nomination not invoked in Senate by Yea-Nay Vote. 48 - 50.', 'Cloture motion on the nomination rejected in Senate.', 'Motion to proceed to executive session to consider the nomination rejected in Senate.'])
      expect(nomStatusKey(nom(act(text)))).toBe('other');
  });

  test('splits: all, civilian, military and the four busiest civilian organizations', () => {
    const list = [
      ...Array.from({ length: 3 }, () => nom({ organization: 'Dept A' })),
      ...Array.from({ length: 2 }, () => nom({ organization: 'Dept B' })),
      nom({ organization: 'Dept C' }),
      nom({ organization: 'Dept D' }),
      nom({ organization: 'Dept E' }),
      nom({ organization: 'Navy', nominationType: { isMilitary: true } }),
      nom({}),
    ];
    const splits = nomSplits(list);
    expect(splits.map((s) => [s[0], s[1]])).toEqual([['all', 'All'], ['civ', 'Civilian'], ['mil', 'Military'], ['org:Dept A', 'Dept A'], ['org:Dept B', 'Dept B'], ['org:Dept C', 'Dept C'], ['org:Dept D', 'Dept D']]);
    const [all, civ, mil, a] = splits;
    expect([list.filter(all[2]).length, list.filter(civ[2]).length, list.filter(mil[2]).length, list.filter(a[2]).length]).toEqual([10, 9, 1, 3]);
    expect(nomSplits([])).toHaveLength(3);
  });

  // Every stage, with a different count for each so the order shows.
  const every = () => {
    const from = (n: number, text: string, actionDate?: string) => Array.from({ length: n }, () => nom({ receivedDate: '2025-01-01', ...act(text, actionDate) }));
    return [
      ...from(8, 'Confirmed by the Senate by Voice Vote.', '2025-01-02'),
      ...from(7, 'Placed on Senate Executive Calendar.'),
      ...from(6, 'Received in the Senate and referred to the Committee on Foreign Relations.'),
      ...from(5, 'Returned to the President under Rule XXXI.', '2025-01-11'),
      ...from(4, 'Received message of withdrawal of nomination from the President.', '2025-01-06'),
      ...from(2, 'Committee on Foreign Relations. Hearings held.'),
      ...from(1, 'Committee on the Judiciary. Reported by Senator Grassley without printed report.'),
      ...from(2, 'Nomination rejected by the Senate by Yea-Nay Vote. 49 - 50.', '2025-01-03'),
      ...from(9, 'Considered by Senate.'),
    ];
  };

  test('stages: every one counted, largest first with Other last, median waits', () => {
    const list = every();
    const stages = nomStages(list, '2025-01-11');
    expect(stages.map((s) => [s.label, s.n, s.note])).toEqual([
      ['Confirmed', 8, 'median 1 day to confirm'],
      ['On the calendar', 7, 'median 10 days waiting'],
      ['In committee', 6, 'median 10 days waiting'],
      ['Returned', 5, 'median 10 days until returned'],
      ['Withdrawn', 4, 'median 5 days until withdrawn'],
      ['Heard or reported', 3, 'median 10 days waiting'],
      ['Rejected', 2, 'median 2 days until rejected'],
      ['Other', 9, ''],
    ]);
    expect(stages.reduce((n, s) => n + s.list.length, 0)).toBe(list.length);
    expect(nomStagesTable(stages).rows.map((r) => r[2])).toContain('1 day to confirm');
    expect(nomStagesTable(stages).rows.at(-1)).toEqual(['Other', 9, '—']);
  });

  test('stages: six show at zero, in the set order; Rejected and Other only with any', () => {
    const none = nomStages([], '2025-01-11');
    expect(none.map((s) => [s.label, s.n, s.note])).toEqual(['Confirmed', 'On the calendar', 'In committee', 'Returned', 'Withdrawn', 'Heard or reported'].map((l) => [l, 0, '']));
    // no received date: counted, left out of the median
    expect(nomStages([nom(act('Referred to committee'))], '2025-01-11')[0]).toMatchObject({ key: 'committee', n: 1, note: '' });
  });

  test('votes on nominations from session lists', () => {
    const item = (o: Record<string, unknown>) => ({ roll: 1, date: '2025-02-03', issue: 'PN12-3', question: 'On the Nomination', result: 'Nomination Confirmed', title: 'A title', yeas: 51, nays: 49, ...o });
    const lists = [
      undefined,
      cast<SenateVoteList>({ votes: [item({}), item({ roll: 2, question: 'On the Cloture Motion', result: 'Cloture Motion Rejected', title: '', yeas: 40, nays: 55, issue: 'PN7' }), item({ issue: 'S. 5' }), item({ question: 'On Passage' }), item({ date: '' })] }),
      cast<SenateVoteList>({}),
    ];
    const out = nominationVotes(lists, 119);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ kind: 'confirm', margin: 2, passed: true, href: '/nomination/119/12-3', t: Date.UTC(2025, 1, 3) });
    expect(out[0].tip).toEqual([
      { head: [{ b: 'A title' }] },
      { text: 'Confirmation vote' },
      { text: 'Feb 3, 2025, Senate roll call 1' },
      { text: '51–49 · Nomination Confirmed' },
      { hint: 'Click to open PN12-3' },
    ]);
    expect(out[1]).toMatchObject({ kind: 'cloture', margin: -15, passed: false, href: '/nomination/119/7' });
    expect(out[1].tip[0]).toEqual({ head: [{ b: 'PN7' }] });
    // a failed cloture vote says which kind it was, in the tip and in the table
    expect(out[1].tip[1]).toEqual({ text: 'Vote to end debate (cloture)' });
    expect(nominationVotes([], 119)).toEqual([]);
  });

  test('summary', () => {
    const v = (kind: 'confirm' | 'cloture', margin: number) => ({ t: 0, margin, kind, passed: true, tip: [] });
    expect(marginsSummary([v('confirm', 50), v('confirm', -5), v('confirm', 10), v('cloture', 1)])).toEqual({ confirmations: 3, median: 10, close: 2 });
    expect(marginsSummary([])).toEqual({ confirmations: 0, median: null, close: 0 });
  });
});

describe('committee meetings', () => {
  const detail = (o: Record<string, unknown> = {}) => ({
    committeeMeeting: { eventId: '100', congress: 119, chamber: 'House', date: '2025-01-15T15:00:00Z', title: 'Hearing', meetingStatus: 'Scheduled', committees: [{ name: 'Rules' }, { name: '' }, { name: 'Ways' }], ...o },
  });
  test('calMeetings dedupes by event and shapes meetings', () => {
    const map = calMeetings([cast<never>(detail()), null, undefined, cast<never>({}), cast<never>(detail({ eventId: undefined })), cast<never>(detail({ title: 'dup' })), cast<never>(detail({ eventId: '101', chamber: undefined, date: undefined, committees: undefined, title: undefined }))]);
    expect([...map.keys()]).toEqual(['100', '101']);
    expect(map.get('100')).toEqual({ date: '2025-01-15T15:00:00Z', title: 'Hearing', chamber: 'House', status: 'Scheduled', committees: 'Rules, Ways', href: '/committee-meeting/119/house/100' });
    expect(map.get('101')).toMatchObject({ date: '', chamber: '', committees: '', href: '/committee-meeting/119//101' });
  });

  const m = (o: Partial<CalMeeting>): CalMeeting => ({ date: '2025-01-15T15:00:00Z', chamber: 'House', committees: '', href: '/m', ...o });
  test('calendar window, strips (House first), upcoming', () => {
    const now = Date.parse('2025-01-15T12:00:00Z');
    const meetings = [
      m({ title: 'a', chamber: 'Senate' }),
      m({ title: 'b', chamber: 'House', date: '2025-01-14T15:00:00Z' }), // before now: not upcoming
      m({ title: 'c', chamber: 'House', date: '2025-01-15T03:00:00Z' }), // Jan 14 evening Eastern
      m({ title: 'd', chamber: 'House', status: 'Canceled' }),
      m({ title: 'e', chamber: 'House', status: 'Postponed' }),
      m({ title: 'f', chamber: 'House', date: '' }),
      m({ title: 'g', chamber: 'Joint', date: '2025-01-16T15:00:00Z' }),
      m({ title: 'h', chamber: 'House', date: '2025-01-15T10:00:00Z' }), // inside the 3 hour grace
      m({ title: 'i', chamber: 'Alpha', date: '2025-01-17T15:00:00Z' }),
    ];
    const cal = meetingCalendar(meetings, '2025-01-15', now);
    expect(cal.today).toBe(toT('2025-01-15'));
    expect(cal.weeks).toBe(16);
    // Monday of that week is Jan 13; the window starts 13 weeks earlier.
    expect(cal.start).toBe(toT('2025-01-13') - 13 * 7 * DAY_MS);
    expect(cal.strips.map((s) => s.name)).toEqual(['House', 'Senate', 'Alpha', 'Joint']);
    const house = cal.strips[0].days;
    expect(house.get(toT('2025-01-14'))!.map((x) => x.title)).toEqual(['b', 'c']);
    expect(house.get(toT('2025-01-15'))!.map((x) => x.title)).toEqual(['h']);
    expect(cal.upcoming.map((x) => x.title)).toEqual(['h', 'a', 'g', 'i']);
  });
  test('sundays, order of chamber comparison and a long list', () => {
    const many = Array.from({ length: 10 }, (_, i) => m({ title: String(i), date: `2025-02-${10 + i}T15:00:00Z`, chamber: i % 2 ? 'Senate' : 'House' }));
    const cal = meetingCalendar(many.reverse(), '2025-01-19', Date.parse('2025-01-01T00:00:00Z'));
    expect(cal.start).toBe(toT('2025-01-13') - 13 * 7 * DAY_MS); // Sunday Jan 19 belongs to the week of Jan 13
    expect(cal.strips.map((s) => s.name)).toEqual(['House', 'Senate']);
    expect(cal.upcoming).toHaveLength(6);
    expect(cal.upcoming.map((x) => x.title)).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(meetingCalendar([], '2025-01-15', 0).strips).toEqual([]);
  });
  test('chambers sort House first whichever side it is compared from', () => {
    const cal = meetingCalendar([m({ chamber: 'Senate' }), m({ chamber: 'House' }), m({ chamber: 'Joint' })], '2025-01-15', 0);
    expect(cal.strips.map((s) => s.name)).toEqual(['House', 'Senate', 'Joint']);
    const cal2 = meetingCalendar([m({ chamber: 'Joint' }), m({ chamber: 'House' }), m({ chamber: 'Senate' })], '2025-01-15', 0);
    expect(cal2.strips.map((s) => s.name)).toEqual(['House', 'Senate', 'Joint']);
    // the API's "NoChamber" is Joint
    expect(meetingCalendar([m({ chamber: 'NoChamber' })], '2025-01-15', 0).strips.map((s) => [s.name, s.days.size])).toEqual([['Joint', 1]]);
  });
});

describe('recordIssues', () => {
  const issue = (num: number, date: string, sections: unknown[] | undefined, vol = 171) => cast<never>({ issue: { volumeNumber: vol, issueNumber: num, issueDate: date, fullIssue: sections ? { sections } : undefined } });
  test('bars sorted oldest first, with page counts, tips and links', () => {
    const out = recordIssues([
      issue(2, '2025-01-03T00:00:00', [{ name: 'Senate', startPage: 'S10', endPage: 'S19' }, { name: 'House', startPage: 'H5', endPage: 'H5' }, { name: 'Extensions of Remarks', startPage: 'E1', endPage: 'E4' }, { name: 'Daily Digest', startPage: 'D1', endPage: 'D2' }, { name: 'Other', startPage: '1', endPage: '2' }]),
      null,
      undefined,
      cast<never>({}),
      issue(1, '2025-01-02T00:00:00', undefined),
      issue(2, '2025-01-03T00:00:00', [{ name: 'Senate', startPage: 'S1', endPage: 'S2' }]), // same key: replaces
    ]);
    expect(out.map((o) => o.date)).toEqual(['2025-01-02', '2025-01-03']);
    expect(out[0].bar.pages).toEqual({ senate: 0, house: 0, ext: 0, digest: 0 });
    expect(out[0].bar.tip[2]).toEqual({ table: [['var(--text)', 'Senate', 0], ['var(--mark)', 'House', 0], [null, 'Extensions of Remarks', 0], [null, 'Daily Digest', 0]] });
    expect(out[1].bar.pages).toEqual({ senate: 2, house: 0, ext: 0, digest: 0 });
    expect(out[1]).toMatchObject({ href: '/daily-congressional-record/171/2' });
    expect(out[1].bar).toMatchObject({ label: 'No. 2', short: 'Jan 3', date: '2025-01-03' });
    expect(out[1].bar.tip).toEqual([
      { head: [{ b: 'Friday, January 3, 2025' }] },
      { text: 'Vol. 171, No. 2' },
      { table: [['var(--text)', 'Senate', 2], ['var(--mark)', 'House', 0], [null, 'Extensions of Remarks', 0], [null, 'Daily Digest', 0]] },
      { hint: 'Click to open the issue' },
    ]);
    const full = recordIssues([issue(3, '2025-01-04T00:00:00', [{ name: 'Senate', startPage: 'S10', endPage: 'S19' }, { name: 'House', startPage: 'H5', endPage: 'H5' }])]);
    expect(full[0].bar.pages).toEqual({ senate: 10, house: 1, ext: 0, digest: 0 });
  });
});

test('no dot or bar on /votes takes a party or yes/no colour; chambers differ by shape and by the key', () => {
  const vote = (chamber: 'House' | 'Senate') => ({ chamber, congress: 119, session: 1, roll: 1, date: '2025-01-06', question: 'q', issue: '', title: '', result: 'Passed', yes: 2, no: 1 });
  const pts = partyLinePoints([vote('House'), vote('Senate')].map((row) => ({ row, d: 1, r: 1, passed: true, href: '/x', D: [1, 0] as [number, number], R: [1, 0] as [number, number] })));
  expect(pts.map((p) => [p.color, p.shape])).toEqual([[undefined, 'dot'], [undefined, 'ring']]);
  const bars = voteMarginBars([vote('House'), vote('Senate')]);
  expect(bars.map((b) => [b.chamber, b.color])).toEqual([['House', 'var(--c-house)'], ['Senate', 'var(--c-pass)']]);
  expect(CHAMBER_MAP_LEGEND.map((l) => [l.text, l.color, l.shape])).toEqual([['House', 'var(--text)', undefined], ['Senate', 'var(--text)', 'ring']]);
  expect(votesMapLabel(1200)).toContain('1,200 roll calls');
});

describe('the calendar grid', () => {
  // Thursday, December 31, 2026: the window starts Monday, September 28.
  const today = toT('2026-12-31');
  const start = toT('2026-12-28') - 13 * 7 * DAY_MS;
  const strip = (name: string, counts: [string, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [toT(d), Array.from({ length: n }, (_, i) => ({ title: `${i}` }))])) });
  const cal = {
    start,
    weeks: 16,
    today,
    strips: [
      strip('House', [['2026-12-01', 1], ['2026-12-02', 2], ['2026-12-03', 3], ['2026-12-04', 5], ['2026-12-07', 6], ['2026-12-08', 9], ['2026-12-09', 10], ['2026-09-01', 4]]),
      strip('Senate', [['2027-01-05', 1]]),
      strip('Joint', [['2026-01-05', 2]]),
    ],
  };
  const day = (block: ReturnType<typeof calendarGrid>['blocks'][number], iso: string) => block.days.find((d) => d.t === toT(iso))!;

  test('every day of the window in each block, with its count, shade and name', () => {
    const { blocks } = calendarGrid(cal);
    const house = blocks[0];
    expect(house.days).toHaveLength(112);
    expect(house.days[0]).toMatchObject({ t: start, week: 0, row: 0, list: [], step: 0 });
    expect(house.days[8]).toMatchObject({ week: 1, row: 1 });
    expect(['2026-12-10', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09'].map((d) => [day(house, d).list.length, day(house, d).step])).toEqual([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 2],
      [5, 2],
      [6, 3],
      [9, 3],
      [10, 4],
    ]);
    expect(day(house, '2026-12-08').label).toBe('House, Tuesday, December 8, 9 meetings');
    expect(day(house, '2026-12-01').label).toBe('House, Tuesday, December 1, 1 meeting');
    expect(day(house, '2026-12-31')).toMatchObject({ today: true, label: 'House, Thursday, December 31, no meetings, today' });
    // the September 1 meetings are before the window, so they aren't counted
    expect([house.total, house.totalText]).toEqual([36, '36 meetings']);
    expect(blocks[1].totalText).toBe('1 meeting');
  });

  test('a Joint block only with meetings in the window', () => {
    expect(calendarGrid(cal).blocks.map((b) => b.name)).toEqual(['House', 'Senate']);
    const joint = calendarGrid({ ...cal, strips: [strip('Joint', [['2026-12-01', 1]])] });
    expect(joint.blocks.map((b) => b.name)).toEqual(['Joint']);
  });

  test('months over the columns, a crowded first one dropped', () => {
    expect(calendarGrid(cal).months).toEqual([
      { week: 1, span: 4, label: 'Oct' },
      { week: 5, span: 5, label: 'Nov' },
      { week: 10, span: 4, label: 'Dec' },
      { week: 14, span: 2, label: 'Jan' },
    ]);
    // a window starting early in a month keeps its name
    expect(calendarGrid({ ...cal, start: toT('2026-12-07') }).months[0]).toEqual({ week: 0, span: 4, label: 'Dec' });
    expect(calendarGrid({ ...cal, weeks: 2 }).months).toEqual([{ week: 1, span: 1, label: 'Oct' }]);
    expect(calendarGrid({ ...cal, weeks: 1 }).months).toEqual([{ week: 0, span: 1, label: 'Sep' }]);
  });

  test('the key names the ranges', () => {
    expect(CALENDAR_RANGES).toEqual(['0', '1 to 2', '3 to 5', '6 to 9', '10 or more']);
  });

  test('the table has the grid’s days and counts', () => {
    const table = meetingCalendarTable(cal);
    expect(table.columns).toEqual(['Chamber', 'Day', 'Meetings']);
    const shown = calendarGrid(cal).blocks.flatMap((b) => b.days.filter((d) => d.list.length).map((d) => [b.name, fmtDay(d.t), d.list.length]));
    expect(table.rows).toEqual(shown);
    expect(table.rows).toHaveLength(8);
    expect(table.rows.at(-1)).toEqual(['Senate', fmtDay(toT('2027-01-05')), 1]);
  });

  test('arrows move a week or a day, skip empty days and stop at edges', () => {
    const at = (week: number, row: number) => ({ week, row });
    const days = [at(1, 1), at(1, 3), at(3, 0), at(3, 4), at(4, 3)];
    const [a, b, c, d, e] = days;
    expect(calendarMove(days, a, 'ArrowDown')).toBe(b);
    expect(calendarMove(days, b, 'ArrowUp')).toBe(a);
    expect(calendarMove(days, b, 'ArrowDown')).toBe(b);
    expect(calendarMove(days, a, 'ArrowUp')).toBe(a);
    // the nearest week with meetings, the same weekday else the nearest
    expect(calendarMove(days, a, 'ArrowRight')).toBe(c);
    expect(calendarMove(days, b, 'ArrowRight')).toBe(d);
    expect(calendarMove(days, d, 'ArrowRight')).toBe(e);
    expect(calendarMove(days, e, 'ArrowRight')).toBe(e);
    expect(calendarMove(days, c, 'ArrowLeft')).toBe(a);
    expect(calendarMove(days, a, 'ArrowLeft')).toBe(a);
  });

  test('the tab stop: the chosen day, the latest up to today, else the next', () => {
    const [house, senate] = calendarGrid(cal).blocks;
    expect(calendarStop(house.days, today)).toBe(toT('2026-12-09'));
    expect(calendarStop(house.days, today, toT('2026-12-02'))).toBe(toT('2026-12-02'));
    expect(calendarStop(house.days, today, toT('2026-12-05'))).toBe(toT('2026-12-09'));
    expect(calendarStop(senate.days, today)).toBe(toT('2027-01-05'));
    expect(calendarStop([], today)).toBeUndefined();
  });
});
