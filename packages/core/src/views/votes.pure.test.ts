import { describe, expect, test } from '@jest/globals';
import type { VoteRow } from '../votes';
import { VOTES_PAGE, VOTES_TEXT, arrangeVotes, marginRows, partyLinePoints, type HouseVoteDetail, type HouseVoteItem, type PartySplit } from './votes';

const row = (o: Partial<VoteRow>): VoteRow => ({ chamber: 'House', congress: 119, session: 1, roll: 1, date: '2025-01-01', question: '', issue: '', title: '', result: 'Passed', ...o });

describe('arrangeVotes', () => {
  const rows = [
    row({ roll: 1, date: '2025-01-01', result: 'Passed', yes: 200, no: 100 }),
    row({ roll: 2, date: '2025-03-01', result: 'Failed', yes: 150, no: 149 }),
    row({ roll: 3, date: '2025-03-01', result: 'Agreed to' }),
    row({ chamber: 'Senate', roll: 4, date: '2025-03-01', result: 'Rejected', yes: 49, no: 51 }),
    row({ roll: 5, date: '2025-02-01', result: 'Other' }),
  ];
  test('newest first, ties by chamber then roll descending', () => {
    expect(arrangeVotes(rows, '', '', 0).sorted.map((r) => r.roll)).toEqual([3, 2, 4, 5, 1]);
  });
  test('result filters', () => {
    expect(arrangeVotes(rows, 'passed', '', 0).filtered.map((r) => r.roll)).toEqual([1, 3]);
    expect(arrangeVotes(rows, 'failed', '', 0).filtered.map((r) => r.roll)).toEqual([2, 4]);
    expect(arrangeVotes(rows, 'bogus', '', 0).filtered).toHaveLength(5);
  });
  test('closest margin first, unknown tallies last, ties newest first', () => {
    expect(arrangeVotes(rows, '', 'margin', 0).sorted.map((r) => r.roll)).toEqual([2, 4, 1, 3, 5]);
  });
  test('paging', () => {
    const many = Array.from({ length: 120 }, (_, i) => row({ roll: i + 1, date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}` }));
    expect(arrangeVotes(many, '', '', 0).page).toHaveLength(VOTES_PAGE);
    expect(arrangeVotes(many, '', '', 100).page).toHaveLength(20);
    expect(arrangeVotes(many, '', '', 200).page).toEqual([]);
  });
});

test('marginRows keeps dated votes with known tallies, oldest first', () => {
  const rows = [
    row({ roll: 9, date: '2025-02-01', yes: 1, no: 2 }),
    row({ roll: 8, date: '2025-01-01', yes: 1 }),
    row({ roll: 7, date: '2025-01-01', yes: 1, no: 1 }),
    row({ chamber: 'Senate', roll: 3, date: '2025-01-01', yes: 1, no: 1 }),
    row({ roll: 2, date: '2025-01-01', yes: 1, no: 1 }),
    row({ roll: 1, date: '2025-01-01', no: 1 }),
    // no date, no place on the chart
    row({ roll: 4, date: '', yes: 1, no: 1 }),
  ];
  expect(marginRows(rows).map((r) => [r.chamber[0], r.roll])).toEqual([['H', 2], ['H', 7], ['S', 3], ['H', 9]]);
});

describe('partyLinePoints', () => {
  const item = (roll: number, extra: Record<string, unknown> = {}) => ({ congress: 119, sessionNumber: 1, rollCallNumber: roll, startDate: '2025-02-01T12:00:00', result: 'Passed', ...extra }) as unknown as HouseVoteItem;
  const detail = (D: [number, number], R: [number, number], result = 'Passed') =>
    ({ result, votePartyTotal: [{ party: { type: 'D' }, yeaTotal: D[0], nayTotal: D[1] }, { party: { type: 'R' }, yeaTotal: R[0], nayTotal: R[1] }] }) as unknown as HouseVoteDetail;

  test('House points from details; skipped without a detail, shares or with a failed detail lookup', () => {
    const byKey = new Map([['a', item(1)], ['b', item(2)], ['c', item(3)], ['d', item(4)], ['e', item(5, { result: 'Failed' })]]);
    const details = new Map<string, HouseVoteDetail | null>([
      ['a', detail([200, 0], [0, 200])],
      ['b', null],
      ['c', { votePartyTotal: [] } as unknown as HouseVoteDetail],
      // 'd' has no detail entry
      ['e', detail([1, 3], [3, 1], 'Failed')],
    ]);
    const pts = partyLinePoints(details, byKey, [], new Map());
    expect(pts.map((p) => p.row.roll)).toEqual([1, 5]);
    expect(pts[0]).toMatchObject({ d: 1, r: 0, passed: true, href: '/house-vote/119/1/1', D: [200, 0], R: [0, 200] });
    expect(pts[1]).toMatchObject({ d: 0.25, r: 0.75, passed: false });
  });
  test('Senate points from member splits; unknown splits and empty parties are skipped', () => {
    const s = (roll: number, result = 'Agreed to') => row({ chamber: 'Senate', roll, result });
    const splits = new Map<string, PartySplit | null>([
      ['S1-1', { D: [40, 5], R: [2, 45] }],
      ['S1-2', null],
      ['S1-3', { D: [0, 0], R: [1, 1] }],
      ['S1-4', { D: [1, 1], R: [0, 0] }],
      ['S1-5', { D: [3, 1], R: [1, 3] }],
    ]);
    const pts = partyLinePoints(new Map(), new Map(), [s(1), s(2), s(3), s(4), s(5, 'Rejected'), s(6)], splits);
    expect(pts.map((p) => p.row.roll)).toEqual([1, 5]);
    expect(pts[0]).toMatchObject({ passed: true, href: '/vote/senate/119/1/1', D: [40, 5], R: [2, 45] });
    expect(pts[0].d).toBeCloseTo(40 / 45);
    expect(pts[1].passed).toBe(false);
  });
  test('House totals missing a count read as zero', () => {
    const byKey = new Map([['a', item(1)]]);
    const d = { result: 'Passed', votePartyTotal: [{ party: { type: 'D' }, yeaTotal: 3 }, { party: { type: 'R' }, nayTotal: 4 }] } as unknown as HouseVoteDetail;
    expect(partyLinePoints(new Map([['a', d]]), byKey, [], new Map())[0]).toMatchObject({ D: [3, 0], R: [0, 4], d: 1, r: 0 });
    const d2 = { result: 'Passed', votePartyTotal: [{ party: { type: 'D' }, yeaTotal: 3 }, { party: { type: 'R' }, yeaTotal: 1, nayTotal: 1 }] } as unknown as HouseVoteDetail;
    expect(partyLinePoints(new Map([['a', d2]]), byKey, [], new Map())[0]).toMatchObject({ D: [3, 0], R: [1, 1] });
    const d3 = { result: 'Passed', votePartyTotal: [{ party: { type: 'D' }, nayTotal: 3 }, { party: { type: 'R' }, yeaTotal: 4 }] } as unknown as HouseVoteDetail;
    expect(partyLinePoints(new Map([['a', d3]]), byKey, [], new Map())[0]).toMatchObject({ D: [0, 3], R: [4, 0] });
  });
});

test('shared wording', () => {
  expect(VOTES_TEXT.failed(1)).toBe('1 vote could not be loaded.');
  expect(VOTES_TEXT.failed(2)).toBe('2 votes could not be loaded.');
  expect(VOTES_TEXT.mapProgress(3, 1200)).toBe('3 of 1,200 votes loaded');
});
