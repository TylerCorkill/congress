import type { SponsoredItem } from '@congress/api/types';
import { describe, expect, it } from 'vitest';
import {
  NO_AREA, PASSED, REACH, STATE_GRID, areaCounts, areaName, areaOf, billChamber, congressBuckets, cut, itemOf, monthBuckets, reachOf, reachRows,
  stateName, type FPBill, type FPItem, type Fingerprint,
} from './fingerprint';
import { STATES } from './format';

const bill = (member: number, type: string, area: number, stage: FPBill['stage'] = 'Introduced'): FPBill => ({
  member, type, number: '1', title: 't', area, stage, introduced: '2023-02-01',
});

// Two Oregon members (a D senator, an R representative), a Texas R senator who moved from
// the House (with a House bill), and an independent.
const FP: Fingerprint = {
  congress: 118,
  members: [
    { bioguideId: 'W1', name: 'Wyden, Ron', party: 'D', state: 'OR', chamber: 'Senate', district: null },
    { bioguideId: 'B1', name: 'Bentz, Cliff', party: 'R', state: 'OR', chamber: 'House', district: 2 },
    { bioguideId: 'C1', name: 'Cruz, Ted', party: 'R', state: 'TX', chamber: 'Senate', district: null },
    { bioguideId: 'S1', name: 'Sanders, Bernie', party: 'I', state: 'VT', chamber: 'Senate', district: null },
  ],
  areas: ['Health', 'Taxation'],
  bills: [bill(0, 's', 0), bill(0, 'sres', 1), bill(1, 'hr', 0), bill(2, 's', 1), bill(2, 'hr', -1), bill(3, 's', 0)],
};

describe('cut', () => {
  const ids = (s: Parameters<typeof cut>[1]) => {
    const r = cut(FP, s);
    return [r.members.map((m) => m.bioguideId), r.bills.map((b) => FP.bills.indexOf(b))];
  };

  it('keeps everything for the whole Congress', () => {
    expect(ids({ party: '', state: '', chamber: '' })).toEqual([['W1', 'B1', 'C1', 'S1'], [0, 1, 2, 3, 4, 5]]);
  });
  it('cuts by party', () => {
    expect(ids({ party: 'R', state: '', chamber: '' })).toEqual([['B1', 'C1'], [2, 3, 4]]);
  });
  it('cuts by state', () => {
    expect(ids({ party: '', state: 'OR', chamber: '' })).toEqual([['W1', 'B1'], [0, 1, 2]]);
  });
  it('cuts by party in a state', () => {
    expect(ids({ party: 'D', state: 'OR', chamber: '' })).toEqual([['W1'], [0, 1]]);
  });
  it("cuts members by their chamber and bills by their own", () => {
    // Cruz sits in the Senate, but his House bill counts under House.
    expect(ids({ party: '', state: '', chamber: 'house' })).toEqual([['B1'], [2, 4]]);
    expect(ids({ party: 'R', state: 'TX', chamber: 'senate' })).toEqual([['C1'], [3]]);
  });
  it('can be empty', () => {
    expect(ids({ party: 'D', state: 'TX', chamber: '' })).toEqual([[], []]);
  });
});

describe('fingerprint helpers', () => {
  it('names areas and chambers', () => {
    expect(areaName(FP, FP.bills[0])).toBe('Health');
    expect(areaName(FP, FP.bills[4])).toBe(NO_AREA);
    expect(billChamber(FP.bills[1])).toBe('senate');
    expect(billChamber(FP.bills[2])).toBe('house');
  });

  it('groups stages into reach', () => {
    expect(['Law', 'To President', 'Passed House', 'Passed Senate', 'Committee', 'Introduced', 'Vetoed', 'Failed'].map((s) => reachOf(s as never))).toEqual([
      'Law', 'To President', 'Passed', 'Passed', 'Committee', 'Introduced', 'Stopped', 'Stopped',
    ]);
    expect([...PASSED]).toEqual(['Law', 'To President', 'Passed']);
    expect(REACH.map(([k]) => k)).toEqual(['Law', 'To President', 'Passed', 'Committee', 'Introduced', 'Stopped']);
  });

  it('reads sponsored items', () => {
    const item = { policyArea: { name: 'Health' }, latestAction: { text: 'Became Public Law' }, introducedDate: '2023-03-01', congress: 118 } as SponsoredItem;
    expect(areaOf(item)).toBe('Health');
    expect(itemOf(item)).toEqual({ area: 'Health', stage: 'Law', introduced: '2023-03-01', congress: 118 });
    expect(itemOf({} as SponsoredItem)).toEqual({ area: 'No policy area yet', stage: 'Introduced', introduced: '', congress: undefined });
  });

  it('counts areas, largest first, ties by name, with parties', () => {
    const items: FPItem[] = [
      { area: 'Tax', stage: 'Law', introduced: '', party: 'R' },
      { area: 'Health', stage: 'Law', introduced: '', party: 'D' },
      { area: 'Health', stage: 'Law', introduced: '', party: 'I' },
      { area: 'Arts', stage: 'Law', introduced: '' },
      { area: 'Tax', stage: 'Law', introduced: '', party: 'R' },
    ];
    expect(areaCounts(items)).toEqual([
      ['Health', { n: 2, D: 1, R: 0, I: 1 }],
      ['Tax', { n: 2, D: 0, R: 2, I: 0 }],
      ['Arts', { n: 1, D: 0, R: 0, I: 0 }],
    ]);
    expect(areaCounts([])).toEqual([]);
  });

  it('buckets by month up to now', () => {
    const items: FPItem[] = [
      { area: '', stage: 'Law', introduced: '2023-01-15' },
      { area: '', stage: 'Law', introduced: '2023-01-20' },
      { area: '', stage: 'Law', introduced: '2024-12-31' },
      { area: '', stage: 'Law', introduced: '2022-12-31' },
      { area: '', stage: 'Law', introduced: '' },
    ];
    const all = monthBuckets(items, 118, Date.UTC(2030, 0, 1));
    expect(all).toHaveLength(24);
    expect(all[0]).toEqual({ t: Date.UTC(2023, 0, 1), n: 2 });
    expect(all[23]).toEqual({ t: Date.UTC(2024, 11, 1), n: 1 });
    expect(monthBuckets(items, 118, Date.UTC(2023, 2, 15)).map((m) => m.n)).toEqual([2, 0, 0]);
    expect(monthBuckets(items, 118, Date.UTC(2020, 0, 1))).toEqual([]);
  });

  it('buckets by Congress with gaps', () => {
    const items = [116, 118, 118, undefined].map((congress) => ({ area: '', stage: 'Law' as const, introduced: '', congress }));
    expect(congressBuckets(items)).toEqual([{ congress: 116, n: 1 }, { congress: 117, n: 0 }, { congress: 118, n: 2 }]);
    expect(congressBuckets([])).toEqual([]);
  });

  it('counts reach rows, keeping Law and Passed', () => {
    const items: FPItem[] = [
      { area: '', stage: 'Committee', introduced: '' },
      { area: '', stage: 'Committee', introduced: '' },
      { area: '', stage: 'Vetoed', introduced: '' },
    ];
    expect(reachRows(items).map((r) => [r.key, r.n])).toEqual([['Law', 0], ['Passed', 0], ['Committee', 2], ['Stopped', 1]]);
    expect(reachRows(items, true)).toHaveLength(6);
    expect(reachRows([])[0]).toEqual({ key: 'Law', label: 'Became law', color: 'var(--success)', n: 0 });
  });

  it('places every state and territory on the tile grid', () => {
    expect(Object.keys(STATE_GRID).sort()).toEqual(Object.keys(STATES).sort());
    const cells = Object.values(STATE_GRID).map(([c, r]) => `${c},${r}`);
    expect(new Set(cells).size).toBe(cells.length);
    expect(stateName('OR')).toBe('Oregon');
    expect(stateName('ZZ')).toBe('ZZ');
  });
});
