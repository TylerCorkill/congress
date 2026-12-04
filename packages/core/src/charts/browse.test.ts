import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type * as G from '@congress/api/generated';
import { describe, expect, it } from 'vitest';
import { toT } from '../format';
import { congressFixture } from '../testing/fixtures';
import type { PartyLinePoint } from '../views/votes';
import type { SenateVoteList, VoteRow } from '../votes';
import {
  CHAMBER_COLOR, NOM_STATUS, calMeetings, houseVotePoints, marginsSummary, meetingCalendar, nomSplits, nomStages, nomStatusKey, nominationVotes,
  partyLinePoints, recordIssues, rollCallTip, voteMarginBars, type CalMeeting,
} from './browse';

type Nomination = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

const houseRow: VoteRow = {
  chamber: 'House', congress: 118, session: 2, roll: 32, date: '2024-02-05', question: 'On passage', issue: 'HR 2882', leg: ['HR', '2882'], title: '', result: 'Passed', yes: 350, no: 58,
};
const senateRow: VoteRow = { chamber: 'Senate', congress: 118, session: 2, roll: 5, date: '2024-01-10', question: 'On cloture', issue: 'PN 12', title: 'T', result: 'Agreed to' };

describe('/votes charts', () => {
  it('writes a roll call tip', () => {
    expect(rollCallTip(houseRow)).toEqual([
      { head: [{ b: expect.stringMatching(/^House roll call 32 · /) }] },
      { text: 'On passage · H.R. 2882' },
      { text: 'Passed · 350–58', muted: true },
    ]);
    expect(rollCallTip(senateRow).slice(1)).toEqual([{ text: 'On cloture · PN 12' }, { text: 'Agreed to', muted: true }]);
  });

  it('makes margin bars by chamber', () => {
    expect(voteMarginBars([houseRow, senateRow]).map((b) => [b.t, b.margin, b.color, b.tip.at(-1)])).toEqual([
      [toT('2024-02-05'), 292, CHAMBER_COLOR.House, { hint: 'Click to open' }],
      [toT('2024-01-10'), 0, CHAMBER_COLOR.Senate, { hint: 'Click to open' }],
    ]);
  });

  it('makes party-line points with their hrefs', () => {
    const p: PartyLinePoint = { row: houseRow, d: 1, r: 0.72, passed: true, href: '/house-vote/118/2/32', D: [202, 0], R: [148, 58] };
    const [pt] = partyLinePoints([p]);
    expect(pt).toMatchObject({ d: 1, r: 0.72, passed: true, color: CHAMBER_COLOR.House, href: '/house-vote/118/2/32' });
    expect(pt.tip.at(-1)).toEqual({
      table: [['var(--c-R)', 'Republicans', '148–58', '72% yea'], ['var(--c-D)', 'Democrats', '202–0', '100% yea']],
    });
  });
});

describe('houseVotePoints', () => {
  const detail = (path: string) => congressFixture<G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse>(path);

  it('makes one point per recorded roll call, skipping repeats and votes without shares', () => {
    const d32 = detail('house-vote/118/2/32');
    const d208 = detail('house-vote/118/1/208');
    const quorum = { houseRollCallVote: { ...d32.houseRollCallVote, rollCallNumber: 999, votePartyTotal: [] } };
    const pts = houseVotePoints([d32, null, undefined, {}, d32, d208, quorum]);
    expect(pts.map((p) => p.href)).toEqual(['/house-vote/118/2/32', '/house-vote/118/1/208']);
    expect(pts[0]).toMatchObject({ d: 1, passed: true });
    expect(pts[0].r).toBeCloseTo(148 / 206);
    expect(pts[0].tip.slice(1)).toEqual([
      { text: 'On Motion to Suspend the Rules and Pass, as Amended · H.R. 2882' },
      { text: 'Passed', muted: true },
      { table: [['var(--c-R)', 'Republicans', '148–58', '72% yea'], ['var(--c-D)', 'Democrats', '202–0', '100% yea']] },
      { hint: 'Click to open' },
    ]);
  });

  it('marks failures and votes on no measure', () => {
    const d = detail('house-vote/118/2/32').houseRollCallVote!;
    const [p] = houseVotePoints([{ houseRollCallVote: { ...d, result: 'Failed', legislationType: undefined, voteQuestion: 'On motion', result_: undefined } as never }]);
    expect(p.passed).toBe(false);
    expect(p.tip[1]).toEqual({ text: 'On motion' });
    const [q] = houseVotePoints([{ houseRollCallVote: { ...d, result: undefined } }]);
    expect(q.tip[2]).toEqual({ text: '', muted: true });
  });
});

describe('nominations', () => {
  const all = congressFixture<{ nominations: Nomination[] }>('nomination/118@limit=250&offset=0').nominations;
  const nom = (text: string, extra: Partial<Nomination> = {}): Nomination => ({ latestAction: { text, actionDate: '2024-03-01' }, receivedDate: '2024-01-01', ...extra }) as Nomination;

  it.each([
    ['Confirmed by the Senate', 'confirmed'],
    ['Received message of withdrawal', 'withdrawn'],
    ['Returned to the President under Rule XXXI', 'returned'],
    ['Motion failed', 'rejected'],
    ['Placed on Senate Executive Calendar', 'calendar'],
    ['Committee on the Judiciary. Hearings held.', 'hearing'],
    ['Received in the Senate', 'committee'],
    ['', 'committee'],
  ])('nomStatusKey(%j) is %s', (text, key) => {
    expect(nomStatusKey(nom(text))).toBe(key);
  });

  it('splits by type and the four busiest civilian organizations', () => {
    const splits = nomSplits(all);
    expect(splits.slice(0, 3).map(([k]) => k)).toEqual(['all', 'civ', 'mil']);
    expect(splits.length).toBeLessThanOrEqual(7);
    const [, , mil] = splits;
    const military = all.filter(mil[2]);
    expect(military.every((n) => n.nominationType?.isMilitary)).toBe(true);
    const civ = all.filter(splits[1][2]);
    expect(civ.length + military.length).toBe(all.length);
    for (const [k, , test] of splits.slice(3)) expect(all.filter(test).every((n) => `org:${n.organization}` === k)).toBe(true);
    expect(nomSplits([])).toHaveLength(3);
  });

  it('stages a subset with median waits', () => {
    const subset = [
      nom('Received in the Senate'),
      nom('Received in the Senate', { receivedDate: '2024-02-01' }),
      nom('Confirmed by the Senate'),
      nom('Hearings held', { receivedDate: undefined }),
    ];
    const st = nomStages(subset, '2024-04-01');
    expect(st.map((s) => [s.key, s.n, s.note, s.share])).toEqual([
      ['committee', 2, 'median 76 days waiting', 0.5],
      ['hearing', 1, '', 0.25],
      ['confirmed', 1, 'median 60 days to confirm', 0.25],
    ]);
    expect(nomStages([nom('Confirmed', { receivedDate: '2024-02-29' })], '2024-04-01')[1].note).toBe('median 1 day to confirm');
    // Committee and Confirmed always show, even empty.
    expect(nomStages([], '2024-04-01').map((s) => [s.key, s.share])).toEqual([['committee', 0], ['confirmed', 0]]);
    expect(NOM_STATUS).toHaveLength(7);
    // The recorded Congress: every nomination in exactly one stage.
    expect(nomStages(all, '2025-01-03').reduce((n, s) => n + s.n, 0)).toBe(all.length);
  });

  it('reads Senate nomination votes and their margins', () => {
    const list = (votes: Partial<SenateVoteList['votes'][number]>[]): SenateVoteList => ({
      chamber: 'Senate', congress: 118, session: 1, source: '', votes: votes.map((v) => ({ roll: 1, date: '2023-05-04', issue: '', question: '', result: '', title: '', yeas: 0, nays: 0, ...v })),
    });
    const votes = nominationVotes(
      [
        list([
          { roll: 1, issue: 'PN123', question: 'On the Cloture Motion', result: 'Cloture Motion Agreed to', yeas: 55, nays: 45 },
          { roll: 2, issue: 'PN123-4', question: 'On the Nomination', result: 'Confirmed', yeas: 51, nays: 49, title: 'Jane Doe' },
          { roll: 3, issue: 'PN9', question: 'On the Nomination', result: 'Rejected', yeas: 40, nays: 60 },
          { roll: 4, issue: 'H.R. 1', question: 'On Passage', result: 'Passed' },
          { roll: 5, issue: 'PN1', question: 'On the Motion', result: 'Agreed to' },
          { roll: 6, issue: 'PN2', question: 'On the Nomination', result: 'Confirmed', date: '' },
        ]),
        undefined,
      ],
      118,
    );
    expect(votes.map((v) => [v.kind, v.margin, v.passed, v.href])).toEqual([
      ['cloture', 10, true, '/nomination/118/123'],
      ['confirm', 2, true, '/nomination/118/123-4'],
      ['confirm', -20, false, '/nomination/118/9'],
    ]);
    expect(votes[1].tip[0]).toEqual({ head: [{ b: 'Jane Doe' }] });
    expect(votes[0].tip.at(-1)).toEqual({ hint: 'Click to open PN123' });
    expect(marginsSummary(votes)).toEqual({ confirmations: 2, median: -9, close: 1 });
    expect(marginsSummary([])).toEqual({ confirmations: 0, median: null, close: 0 });
  });
});

describe('committee meetings', () => {
  const dir = fileURLToPath(new URL('../../../../fixtures/upstream/congress/committee-meeting/118/house/', import.meta.url));
  const details = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => congressFixture<G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse>(`committee-meeting/118/house/${f.replace(/\.json$/, '')}`));

  it('reads recorded details, once per event', () => {
    const map = calMeetings([...details, details[0], null, undefined, {}, { committeeMeeting: {} }]);
    expect(map.size).toBe(details.length);
    const first = details[0].committeeMeeting!;
    expect(map.get(String(first.eventId))).toMatchObject({ chamber: 'House', href: `/committee-meeting/118/house/${first.eventId}` });
    expect(calMeetings([{ committeeMeeting: { eventId: '1' } }]).get('1')).toEqual({ date: '', title: undefined, chamber: '', status: undefined, committees: '', href: '/committee-meeting/undefined//1' });
  });

  it('lays out 16 weeks to the end of this week, House first, without canceled meetings', () => {
    const m = (date: string, chamber: string, status?: string): CalMeeting => ({ date, chamber, status, committees: '', href: '' });
    const meetings = [
      m('2024-03-04T15:00:00Z', 'Senate'),
      m('2024-03-05T02:00:00Z', 'House'), // Mar 4 in Eastern time
      m('2024-03-05T15:00:00Z', 'House'),
      m('2024-03-05T18:00:00Z', 'House'),
      m('2024-03-06T15:00:00Z', 'House', 'Canceled'),
      m('2024-03-07T15:00:00Z', 'Joint'),
      m('', 'House'),
      ...Array.from({ length: 8 }, (_, i) => m(`2024-03-${10 + i}T15:00:00Z`, 'Senate')),
    ];
    const cal = meetingCalendar(meetings, '2024-03-06', Date.parse('2024-03-06T12:00:00Z'));
    expect(cal.today).toBe(toT('2024-03-06'));
    expect(new Date(cal.start).toISOString().slice(0, 10)).toBe('2023-12-04'); // a Monday, 13 weeks before this one
    expect(cal.weeks).toBe(16);
    expect(cal.strips.map((s) => s.name)).toEqual(['House', 'Joint', 'Senate']);
    expect([...cal.strips[0].days].map(([t, l]) => [new Date(t).toISOString().slice(0, 10), l.length])).toEqual([['2024-03-04', 1], ['2024-03-05', 2]]);
    expect(cal.upcoming.map((x) => x.date)).toEqual(['2024-03-07T15:00:00Z', ...Array.from({ length: 5 }, (_, i) => `2024-03-${10 + i}T15:00:00Z`)]);
    // A Sunday rolls back to its Monday.
    expect(new Date(meetingCalendar([], '2024-03-10', 0).start).toISOString().slice(0, 10)).toBe('2023-12-04');
    expect(meetingCalendar([m('2024-01-01T15:00:00Z', 'Senate'), m('2024-01-01T15:00:00Z', 'Joint')], '2024-01-02', 0).strips.map((s) => s.name)).toEqual(['Joint', 'Senate']);
  });
});

describe('recordIssues', () => {
  it('makes one bar per issue, oldest first', () => {
    const a = congressFixture<G.GetDailyCongressionalRecordIssueApiResponse>('daily-congressional-record/170/101');
    const b = congressFixture<G.GetDailyCongressionalRecordIssueApiResponse>('daily-congressional-record/170/100');
    const out = recordIssues([a, b, a, null, undefined, {}]);
    expect(out.map((x) => x.href)).toEqual(['/daily-congressional-record/170/100', '/daily-congressional-record/170/101']);
    const bar = out[0].bar;
    expect(bar.label).toBe('No. 100');
    expect(bar.tip[1]).toEqual({ text: expect.stringMatching(/^Vol\. 170, No\. 100 · \d+ pages$/) });
    expect(bar.tip.at(-1)).toEqual({ hint: 'Click to open the issue' });
    const table = bar.tip.find((t) => 'table' in t) as { table: unknown[][] };
    expect(table.table.every((row) => typeof row[2] === 'number' && row[2] > 0)).toBe(true);
  });
});
