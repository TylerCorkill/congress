import { describe, expect, test } from '@jest/globals';
import type { SponsoredItem } from '@congress/api/types';
import {
  NO_AREA, PASSED, REACH, STATE_GRID, areaCounts, areaName, areaOf, billChamber, congressBuckets, cut, itemOf, monthBuckets, reachOf, reachRows,
  stateName, memberListFilling, type FPBill, type FPItem, type FPMember, type Fingerprint,
} from './fingerprint';
import { STATES } from './format';

const mem = (id: string, party: FPMember['party'], state: string, chamber: FPMember['chamber']): FPMember => ({ bioguideId: id, name: id, party, state, chamber, district: null });
const bill = (member: number, type: string, area = 0): FPBill => ({ member, type, number: '1', title: 't', area, stage: 'Introduced', introduced: '2025-01-05' });
const fp: Fingerprint = {
  congress: 119,
  areas: ['Health', 'Taxes'],
  members: [mem('a', 'D', 'OR', 'Senate'), mem('b', 'R', 'OR', 'House'), mem('c', 'R', 'TX', 'House')],
  bills: [bill(0, 's'), bill(0, 'hr'), bill(1, 'hres', 1), bill(2, 'sres', -1)],
};

describe('area and chamber of a bill', () => {
  test('areaName', () => {
    expect(areaName(fp, fp.bills[2])).toBe('Taxes');
    expect(areaName(fp, fp.bills[3])).toBe(NO_AREA);
  });
  test.each([['s', 'senate'], ['sjres', 'senate'], ['hr', 'house'], ['hconres', 'house']])('billChamber(%s)', (type, c) => {
    expect(billChamber(bill(0, type))).toBe(c);
  });
});

describe('cut', () => {
  const none = { party: '', state: '', chamber: '' } as const;
  test('no scope keeps everything', () => {
    const r = cut(fp, none);
    expect(r.members).toHaveLength(3);
    expect(r.bills).toHaveLength(4);
  });
  test('by party', () => {
    const r = cut(fp, { ...none, party: 'R' });
    expect(r.members.map((m) => m.bioguideId)).toEqual(['b', 'c']);
    expect(r.bills.map((b) => b.member)).toEqual([1, 2]);
  });
  test('by state', () => {
    expect(cut(fp, { ...none, state: 'OR' }).members).toHaveLength(2);
  });
  test('by chamber: members by their seat, bills by their own type', () => {
    const r = cut(fp, { ...none, chamber: 'house' });
    expect(r.members.map((m) => m.bioguideId)).toEqual(['b', 'c']);
    // the senator's House bill (hr) stays under House
    expect(r.bills.map((b) => b.type)).toEqual(['hr', 'hres']);
    expect(cut(fp, { ...none, chamber: 'senate' }).bills.map((b) => b.type)).toEqual(['s', 'sres']);
  });
  test('a party within a state', () => {
    expect(cut(fp, { party: 'R', state: 'OR', chamber: '' }).members.map((m) => m.bioguideId)).toEqual(['b']);
  });
});

describe('stages', () => {
  test.each([
    ['Passed House', 'Passed'], ['Passed Senate', 'Passed'], ['Vetoed', 'Stopped'], ['Failed', 'Stopped'], ['Law', 'Law'], ['Committee', 'Committee'],
  ] as const)('reachOf(%s)', (stage, out) => {
    expect(reachOf(stage)).toBe(out);
  });
  test('constants', () => {
    expect(REACH.map((r) => r[0])).toEqual(['Law', 'To President', 'Passed', 'Committee', 'Introduced', 'Stopped']);
    expect(PASSED.has('Passed')).toBe(true);
    expect(REACH.map((r) => r[2])).toEqual(['var(--text)', 'var(--mark)', 'var(--mark)', 'var(--mark)', 'var(--mark)', 'var(--mark)']);
  });
});

describe('sponsored items', () => {
  test('areaOf and itemOf', () => {
    const full = { policyArea: { name: 'Health' }, latestAction: { text: 'Became Public Law No: 1' }, introducedDate: '2025-02-03', congress: 119 } as SponsoredItem;
    expect(areaOf(full)).toBe('Health');
    expect(itemOf(full)).toEqual({ area: 'Health', stage: 'Law', introduced: '2025-02-03', congress: 119 });
    const sparse = {} as SponsoredItem;
    expect(areaOf(sparse)).toBe('No policy area yet');
    expect(itemOf(sparse)).toEqual({ area: 'No policy area yet', stage: 'Introduced', introduced: '', congress: undefined });
  });
});

const item = (area: string, stage: FPItem['stage'], introduced = '2025-01-05', extra: Partial<FPItem> = {}): FPItem => ({ area, stage, introduced, ...extra });

describe('areaCounts', () => {
  test('largest first, ties by name, with the party split', () => {
    const r = areaCounts([item('B', 'Law', '', { party: 'D' }), item('A', 'Law'), item('C', 'Law', '', { party: 'R' }), item('C', 'Law', '', { party: 'I' }), item('C', 'Law', '', { party: 'R' })]);
    expect(r).toEqual([
      ['C', { n: 3, D: 0, R: 2, I: 1 }],
      ['A', { n: 1, D: 0, R: 0, I: 0 }],
      ['B', { n: 1, D: 1, R: 0, I: 0 }],
    ]);
  });
});

describe('monthBuckets', () => {
  test('counts months up to now, ignoring dates outside the Congress', () => {
    const now = Date.UTC(2025, 2, 15);
    const r = monthBuckets([item('a', 'Law', '2025-01-05'), item('a', 'Law', '2025-01-30'), item('a', 'Law', '2025-03-01'), item('a', 'Law', '2030-01-01'), item('a', 'Law', '')], 119, now);
    expect(r.map((m) => m.n)).toEqual([2, 0, 1]);
    expect(r[0].t).toBe(Date.UTC(2025, 0, 1));
  });
  test('before the Congress starts there are no months', () => {
    expect(monthBuckets([], 119, Date.UTC(2024, 0, 1))).toEqual([]);
  });
});

describe('congressBuckets', () => {
  test('fills gaps', () => {
    expect(congressBuckets([item('a', 'Law', '', { congress: 116 }), item('a', 'Law', '', { congress: 118 }), item('a', 'Law', '', { congress: 118 }), item('a', 'Law')])).toEqual([
      { congress: 116, n: 1 }, { congress: 117, n: 0 }, { congress: 118, n: 2 },
    ]);
  });
  test('none', () => {
    expect(congressBuckets([item('a', 'Law')])).toEqual([]);
  });
});

describe('reachRows', () => {
  test('hides empty rows except Law and Passed', () => {
    const r = reachRows([item('a', 'Introduced'), item('a', 'Passed House'), item('a', 'Vetoed')]);
    expect(r.map((x) => [x.key, x.n])).toEqual([['Law', 0], ['Passed', 1], ['Introduced', 1], ['Stopped', 1]]);
  });
  test('keepEmpty keeps all six', () => {
    expect(reachRows([], true)).toHaveLength(6);
  });
});

test('state grid covers every state and territory in STATES', () => {
  expect(Object.keys(STATE_GRID).sort()).toEqual(Object.keys(STATES).sort());
});

test('stateName falls back to the code', () => {
  expect(stateName('OR')).toBe('Oregon');
  expect(stateName('ZZ')).toBe('ZZ');
});

describe('memberListFilling', () => {
  const at = Date.UTC(2027, 0, 10);
  const of = (congress: number, members: number, now = at) => memberListFilling({ congress, members: Array.from({ length: members }), areas: [], bills: [] } as unknown as Fingerprint, now);
  test('only the current Congress, in its first two months, with seats not yet listed', () => {
    expect(of(120, 12)).toBe(true);
    expect(of(120, 529)).toBe(true);
    expect(of(120, 530)).toBe(false);
    expect(of(119, 12)).toBe(false);
    expect(of(120, 12, Date.UTC(2027, 2, 3))).toBe(false);
    expect(memberListFilling({ congress: 93, members: [], areas: [], bills: [] })).toBe(false);
  });
});
