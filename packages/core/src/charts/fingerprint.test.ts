import { describe, expect, it } from 'vitest';
import { cut, type FPBill, type FPItem, type Fingerprint } from '../fingerprint';
import {
  PARTY_COLOR, STATE_STEPS, areaTiles, byPartyRows, compareBlurb, compareRows, delegationRows, divergingScale, quantileStep, shareAt, sharePct,
  shareOfAreasRows, stateTiles,
} from './fingerprint';

const bill = (member: number, area: number, type = 'hr'): FPBill => ({ member, type, number: '1', title: '', area, stage: 'Introduced', introduced: '2023-02-01' });

// Oregon: a D senator, an R representative (district 2) and an at-large D; Vermont: an I
// senator; Texas: an R senator with no bills.
const FP: Fingerprint = {
  congress: 118,
  members: [
    { bioguideId: 'W1', name: 'Wyden, Ron', party: 'D', state: 'OR', chamber: 'Senate', district: null },
    { bioguideId: 'B1', name: 'Bentz, Cliff', party: 'R', state: 'OR', chamber: 'House', district: 2 },
    { bioguideId: 'A1', name: 'At, Large', party: 'D', state: 'OR', chamber: 'House', district: null },
    { bioguideId: 'S1', name: 'Sanders, Bernie', party: 'I', state: 'VT', chamber: 'Senate', district: null },
    { bioguideId: 'C1', name: 'Cruz, Ted', party: 'R', state: 'TX', chamber: 'Senate', district: null },
  ],
  areas: ['Health', 'Taxation', 'Arts'],
  bills: [
    ...Array.from({ length: 12 }, () => bill(0, 0, 's')),
    ...Array.from({ length: 10 }, () => bill(1, 0)),
    ...Array.from({ length: 3 }, () => bill(1, 1)),
    bill(2, 2),
    bill(2, -1),
    bill(3, 1, 's'),
  ],
};
const all = cut(FP, { party: '', state: '', chamber: '' });

describe('areaTiles', () => {
  const items: FPItem[] = [
    { area: 'Health', stage: 'Law', introduced: '', party: 'D' },
    { area: 'Health', stage: 'Law', introduced: '', party: 'R' },
    { area: 'Tax', stage: 'Law', introduced: '', party: 'I' },
  ];
  it('makes a tile per area with its share', () => {
    expect(areaTiles(items, { scopeNote: 'all bills' })).toEqual([
      { key: 'Health', name: 'Health', n: 2, split: undefined, tip: [{ head: [{ b: 'Health' }] }, { text: '2 bills · 67% of all bills' }, { hint: 'Click to list them' }] },
      { key: 'Tax', name: 'Tax', n: 1, split: undefined, tip: [{ head: [{ b: 'Tax' }] }, { text: '1 bill · 33% of all bills' }, { hint: 'Click to list them' }] },
    ]);
  });
  it('adds the party split', () => {
    const [health, tax] = areaTiles(items, { split: true, scopeNote: 'x' });
    expect(health.split).toEqual({ D: 1, R: 1, I: 0 });
    expect(health.tip[2]).toEqual({ text: 'D 1 · R 1' });
    expect(tax.tip[2]).toEqual({ text: 'D 0 · R 0 · I 1' });
    expect(areaTiles([], { scopeNote: 'x' })).toEqual([]);
  });
});

describe('group panels', () => {
  it('compares parties in the largest areas', () => {
    expect(byPartyRows(FP, all.bills)).toEqual({
      rows: [
        { key: 'Health', label: 'Health', left: 12, right: 10 },
        { key: 'Taxation', label: 'Taxation', left: 0, right: 3 },
        { key: 'Arts', label: 'Arts', left: 1, right: 0 },
      ],
      independents: 1,
    });
    const scale = divergingScale([{ left: 12, right: 10 }, { left: 0, right: 3 }]);
    expect([scale(12), scale(6), scale(0), scale(0.01)]).toEqual([1, 0.5, 0, 0.008]);
    expect(divergingScale([])(1)).toBe(1);
  });

  it("shares a party's bills in areas with at least 20", () => {
    const d = cut(FP, { party: 'D', state: '', chamber: '' });
    expect(shareOfAreasRows(FP, d.bills, all.bills)).toEqual([{ key: 'Health', label: 'Health', value: 12 / 22, mark: 0.5 }]);
    const r = cut(FP, { party: 'R', state: '', chamber: '' });
    expect(shareOfAreasRows(FP, r.bills, all.bills)[0].value).toBe(10 / 22);
    expect(shareOfAreasRows(FP, [], all.bills)[0].value).toBe(0);
    // Largest share first.
    const two: Fingerprint = { ...FP, bills: [...Array.from({ length: 20 }, () => bill(0, 0)), ...Array.from({ length: 20 }, (_, i) => bill(i < 15 ? 0 : 1, 1))] };
    const dTwo = cut(two, { party: 'D', state: '', chamber: '' });
    expect(shareOfAreasRows(two, dTwo.bills, two.bills).map((r) => [r.key, r.value])).toEqual([['Health', 1], ['Taxation', 0.75]]);
    expect([shareAt(0.5), shareAt(-1), shareAt(2), shareAt(0.1, 0.2)]).toEqual([0.5, 0, 1, 0.5]);
    expect(sharePct(0.456)).toBe('46%');
    expect(PARTY_COLOR.D).toBe('var(--c-D)');
  });

  it('tiles every state by bills per member or in total', () => {
    const href = (s: string) => `/fingerprint/118?state=${s}`;
    const per = stateTiles(FP, all.members, all.bills, '', 'per', href);
    const or = per.find((t) => t.code === 'OR')!;
    expect(or).toEqual({ code: 'OR', col: 2, row: 4, value: 27 / 3, text: '9.0', label: 'Oregon: 27 bills from 3 members, 9.0 per member', href: '/fingerprint/118?state=OR' });
    expect(per.find((t) => t.code === 'VT')).toMatchObject({ value: 1, text: '1.0', label: 'Vermont: 1 bill from 1 member, 1.0 per member' });
    expect(per.find((t) => t.code === 'TX')).toMatchObject({ value: 0, text: '0.0' });
    expect(per.find((t) => t.code === 'CA')).toMatchObject({ value: null, text: undefined, label: 'California: no members in the delegation' });
    const total = stateTiles(FP, all.members, all.bills, '', 'total', href);
    expect(total.find((t) => t.code === 'OR')).toMatchObject({ value: 27, text: '27' });
    expect(total.find((t) => t.code === 'CA')?.value).toBeNull();
    const d = cut(FP, { party: 'D', state: '', chamber: '' });
    const dTiles = stateTiles(FP, d.members, d.bills, 'D', 'per', href);
    expect(dTiles.find((t) => t.code === 'OR')?.label).toBe('Oregon: 14 bills from 2 Democrats, 7.0 per member');
    expect(dTiles.find((t) => t.code === 'TX')?.label).toBe('Texas: no Democrats in the delegation');
    // Ten or more per member: whole numbers.
    const big = stateTiles(FP, [FP.members[0]], all.bills.filter((b) => b.member === 0), '', 'per', href);
    expect(big.find((t) => t.code === 'OR')?.text).toBe('12');
    expect(per).toHaveLength(56);
  });

  it('steps values by quantile', () => {
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(sorted.map((v) => quantileStep(v, sorted))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7]);
    expect(quantileStep(100, sorted)).toBe(7);
    expect(quantileStep(3, [3])).toBe(STATE_STEPS.length - 1);
    expect(quantileStep(1, [1, 2], 4)).toBe(0);
  });

  it("lists a state's delegation, most bills first", () => {
    const or = cut(FP, { party: '', state: 'OR', chamber: '' });
    expect(delegationRows(FP, or.members, or.bills).map((r) => [r.m.bioguideId, r.n, r.topArea, r.tag, r.seat, r.fill])).toEqual([
      ['B1', 13, 'Health', 'R-OR-2', 'House · District 2 · most in Health', 1],
      ['W1', 12, 'Health', 'D-OR', 'Senate · most in Health', 12 / 13],
      ['A1', 2, 'Arts', 'D-OR', 'House · At-large · most in Arts', 2 / 13],
    ]);
    const tx = cut(FP, { party: '', state: 'TX', chamber: '' });
    expect(delegationRows(FP, tx.members, tx.bills)).toEqual([{ m: FP.members[4], n: 0, topArea: undefined, tag: 'R-TX', seat: 'Senate', fill: 0 }]);
    // Ties: by name.
    const tie = delegationRows(FP, [FP.members[3], FP.members[2]], [bill(2, 1), bill(3, 0)]);
    expect(tie.map((r) => r.m.name)).toEqual(['At, Large', 'Sanders, Bernie']);
    expect(delegationRows(FP, [FP.members[2]], [bill(2, 1), bill(2, 0)])[0].topArea).toBe('Health');
  });

  it('compares a state with a baseline', () => {
    const or = cut(FP, { party: '', state: 'OR', chamber: '' });
    const { rows, scale } = compareRows(FP, or.bills, all.bills);
    expect(rows).toEqual([
      { key: 'Health', label: 'Health', value: 22 / 27, mark: 22 / 28 },
      { key: 'Taxation', label: 'Taxation', value: 3 / 27, mark: 4 / 28 },
      { key: 'Arts', label: 'Arts', value: 1 / 27, mark: 1 / 28 },
    ]);
    expect(scale).toBe(0.85);
    expect(compareRows(FP, [], [])).toEqual({ rows: [], scale: 0.05 });
    // Ties sort by name.
    expect(compareRows(FP, [bill(0, 1), bill(0, 0)], []).rows.map((r) => r.key)).toEqual(['Health', 'Taxation']);
    expect(compareBlurb('Oregon', 'the whole Congress')).toBe(
      'Share of bills in each policy area (no policy area yet left out). A bar past the line: a bigger share of Oregon’s bills than of the whole Congress’s.',
    );
  });
});
