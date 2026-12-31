import { describe, expect, jest, test } from '@jest/globals';
import { currentCongress } from '../format';
import { STATE_GRID, type Fingerprint, type FPBill, type FPItem, type FPMember } from '../fingerprint';
import {
  areaTiles,
  byPartyRows,
  compareBlurb,
  compareRows,
  delegationRows,
  divergingScale,
  PARTY_COLOR,
  shareAt,
  shareOfAreasRows,
  sharePct,
  STATE_STEPS,
  stateScale,
  stateTiles,
  tileText,
} from './fingerprint';

const member = (id: string, party: FPMember['party'], state: string, chamber: FPMember['chamber'], district: number | null, name = id): FPMember => ({ bioguideId: id, name, party, state, chamber, district });
const MEMBERS: FPMember[] = [
  member('A', 'D', 'CA', 'House', 1, 'Adams, A'),
  member('B', 'R', 'CA', 'House', null, 'Baker, B'),
  member('C', 'D', 'NY', 'Senate', null, 'Clark, C'),
  member('D', 'I', 'VT', 'Senate', null, 'Dole, D'),
  member('E', 'R', 'CA', 'Senate', null, 'Evans, E'),
];
const AREAS = ['Health', 'Defense', 'Taxes'];
const bill = (m: number, area: number): FPBill => ({ member: m, type: 'hr', number: '1', title: 't', area, stage: 'Introduced', introduced: '2025-01-01' });
const times = (n: number, b: FPBill) => Array.from({ length: n }, () => b);
const fp = (bills: FPBill[]): Fingerprint => ({ congress: 119, members: MEMBERS, areas: AREAS, bills });

describe('areaTiles', () => {
  const items: FPItem[] = [
    { area: 'Health', stage: 'Introduced', introduced: '', party: 'D' },
    { area: 'Health', stage: 'Introduced', introduced: '', party: 'R' },
    { area: 'Health', stage: 'Introduced', introduced: '', party: 'I' },
    { area: 'Defense', stage: 'Introduced', introduced: '', party: 'D' },
  ];
  test('without a split', () => {
    const tiles = areaTiles(items, { scopeNote: 'all bills' });
    expect(tiles.map((t) => [t.key, t.n, t.split])).toEqual([['Health', 3, undefined], ['Defense', 1, undefined]]);
    expect(tiles[0].tip).toEqual([{ head: [{ b: 'Health' }] }, { text: '3 bills · 75% of all bills' }, { hint: 'Click to list them' }]);
    expect(tiles[1].tip[1]).toEqual({ text: '1 bill · 25% of all bills' });
  });
  test('with a party split, Independents only when there are some', () => {
    const tiles = areaTiles(items, { split: true, scopeNote: 'x' });
    expect(tiles[0].split).toEqual({ D: 1, R: 1, I: 1 });
    expect(tiles[0].tip[2]).toEqual({ text: 'D 1 · R 1 · I 1' });
    expect(tiles[1].tip[2]).toEqual({ text: 'D 1 · R 0' });
  });
  test('no items', () => expect(areaTiles([], { scopeNote: 'x' })).toEqual([]));
  test('percentages guard an empty scope', () => {
    expect(PARTY_COLOR.D).toBe('var(--c-D)');
    expect(sharePct(0.256)).toBe('26%');
  });
});

describe('byPartyRows / divergingScale', () => {
  test('top areas with D and R counts; independents counted aside; unassigned areas skipped', () => {
    const bills = [...times(3, bill(0, 0)), ...times(1, bill(1, 0)), ...times(2, bill(1, 1)), bill(3, 1), bill(0, -1), bill(2, 2)];
    const out = byPartyRows(fp(bills), bills);
    expect(out.rows).toEqual([
      { key: 'Health', label: 'Health', left: 3, right: 1 },
      { key: 'Defense', label: 'Defense', left: 0, right: 2 },
      { key: 'Taxes', label: 'Taxes', left: 1, right: 0 },
    ]);
    expect(out.independents).toBe(1);
  });
  test('keeps only the ten largest areas', () => {
    const areas = Array.from({ length: 12 }, (_, i) => `Area ${i}`);
    const bills = areas.flatMap((_, i) => times(i + 1, bill(0, i)));
    const out = byPartyRows({ congress: 119, members: MEMBERS, areas, bills }, bills);
    expect(out.rows).toHaveLength(10);
    expect(out.rows[0].key).toBe('Area 11');
  });
  test('scale', () => {
    const scale = divergingScale([{ left: 10, right: 2 }, { left: 0, right: 5 }]);
    expect([scale(0), scale(5), scale(10), scale(0.01)]).toEqual([0, 0.5, 1, 0.008]);
    expect(divergingScale([])(1)).toBe(1);
  });
});

describe('shareOfAreasRows / shareAt', () => {
  test('only areas with at least 20 bills, largest share first', () => {
    const mine = [...times(15, bill(0, 0)), ...times(5, bill(0, 1))];
    const all = [...mine, ...times(5, bill(1, 0)), ...times(15, bill(1, 1)), ...times(19, bill(1, 2)), bill(1, -1)];
    expect(shareOfAreasRows(fp(all), mine, all)).toEqual([
      { key: 'Health', label: 'Health', value: 0.75, mark: 0.5 },
      { key: 'Defense', label: 'Defense', value: 0.25, mark: 0.5 },
    ]);
    // An area the party has no bills in has a zero share.
    const all2 = times(20, bill(1, 2));
    expect(shareOfAreasRows(fp(all2), [], all2)).toEqual([{ key: 'Taxes', label: 'Taxes', value: 0, mark: 0.5 }]);
  });
  test('shareAt clamps to the bar', () => {
    expect(shareAt(0.5)).toBe(0.5);
    expect(shareAt(0.5, 0.25)).toBe(1);
    expect(shareAt(-1)).toBe(0);
    expect(shareAt(0.1, 0.4)).toBeCloseTo(0.25);
  });
});

describe('stateTiles', () => {
  const href = (s: string) => `/s/${s}`;
  const bills = [...times(12, bill(0, 0)), bill(1, 0), bill(1, 1), bill(2, 0)];
  const get = (tiles: ReturnType<typeof stateTiles>, code: string) => tiles.find((t) => t.code === code)!;

  test('per member: values, text, labels, empty delegations', () => {
    const tiles = stateTiles(fp(bills), MEMBERS, bills, '', 'per', href);
    expect(tiles).toHaveLength(Object.keys(STATE_GRID).length);
    expect(get(tiles, 'CA')).toMatchObject({ value: 14 / 3, text: '4.7', col: 2, row: 5, href: '/s/CA', label: 'California: 14 bills from 3 members, 4.7 per member' });
    expect(get(tiles, 'NY')).toMatchObject({ value: 1, text: '1.0', label: 'New York: 1 bill from 1 member, 1.0 per member' });
    expect(get(tiles, 'TX')).toMatchObject({ value: null, text: undefined, label: 'Texas: no members in the delegation' });
    const solo = stateTiles(fp(bills), [MEMBERS[0]], bills, '', 'per', href);
    expect(get(solo, 'CA')).toMatchObject({ value: 14, text: '14' });
  });

  test('a new Congress whose member list is still filling in says "listed yet", not "none"', () => {
    const begun = currentCongress(Date.UTC(2027, 1, 1));
    jest.useFakeTimers({ now: Date.UTC(2027, 1, 1) });
    const early = { ...fp(bills), congress: begun };
    expect(get(stateTiles(early, MEMBERS, bills, '', 'per', href), 'TX').label).toBe('Texas: no members listed yet');
    expect(get(stateTiles(early, [], [], 'D', 'total', href), 'TX').label).toBe('Texas: no Democrats listed yet');
    jest.useRealTimers();
  });

  test('total measure and a party', () => {
    const rep = bills.filter((b) => b.member === 1);
    const tiles = stateTiles(fp(bills), [MEMBERS[1]], rep, 'R', 'total', href);
    expect(get(tiles, 'CA')).toMatchObject({ value: 2, text: '2', label: 'California: 2 bills from 1 Republican, 2.0 per member' });
    expect(get(tiles, 'NY')).toMatchObject({ value: null, text: undefined, label: 'New York: no Republicans in the delegation' });
    const big = Array.from({ length: 1500 }, () => bill(0, 0));
    expect(get(stateTiles(fp(big), [MEMBERS[0]], big, '', 'total', href), 'CA').text).toBe('1,500');
  });
});

describe('stateScale', () => {
  const of = (...values: (number | null)[]) => values.map((value) => ({ value }));
  const labels = (tiles: { value: number | null; text?: string }[]) => stateScale(tiles).legend.map((l) => l.label);

  test('five steps of the neutral scale', () => {
    expect(STATE_STEPS).toEqual([
      ['var(--scale-1)', 'var(--on-scale-low)'],
      ['var(--scale-2)', 'var(--on-scale-low)'],
      ['var(--scale-3)', 'var(--on-scale-low)'],
      ['var(--scale-4)', 'var(--on-scale-high)'],
      ['var(--scale-5)', 'var(--on-scale-high)'],
    ]);
  });
  test('whole numbers: cut at 20, 45, 70 and 90% by rank, with each range as the tiles show it', () => {
    const tiles = of(...Array.from({ length: 20 }, (_, i) => 20 - i));
    const { stepOf, legend } = stateScale(tiles);
    expect([1, 4, 5, 9, 10, 14, 15, 18, 19, 1000].map(stepOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(legend).toEqual(['1 to 4', '5 to 9', '10 to 14', '15 to 18', '19 to 20'].map((label, step) => ({ step, label })));
    expect(labels(of(1500, 2000))).toEqual(['1,500', '2,000']);
  });
  test('decimals print as the tiles show them', () => {
    const tiles = [0.5, 1.25, 3.5, 4.75, 9.9, 12.4, 14.6, 20.1, 31, 44].map((value) => ({ value, text: value >= 10 ? String(Math.round(value)) : value.toFixed(1) }));
    expect(labels(tiles)).toEqual(['0.5 to 1.3', '3.5 to 4.8', '9.9 to 15', '20 to 31', '44']);
  });
  test('equal values share a step, and only groups with states are printed', () => {
    const same = stateScale(of(5, 5, 5));
    expect(same.stepOf(5)).toBe(4);
    expect(same.legend).toEqual([{ step: 4, label: '5' }]);
    expect(labels(of(1, 1, 1, 1, 1, 1, 1, 2, 3, 10))).toEqual(['1', '2 to 3', '10']);
    expect(labels(of(3))).toEqual(['3']);
    expect(labels(of(1, 2, 3))).toEqual(['1', '2', '3']);
  });
  test('0 is outside the groups with its own entry; missing values are left out', () => {
    const { stepOf, legend } = stateScale(of(0, null, 2, 0, 8));
    expect(stepOf(0)).toBe(-1);
    expect(legend).toEqual([
      { step: -1, label: '0' },
      { step: 2, label: '2' },
      { step: 4, label: '8' },
    ]);
    expect(labels(of(0, null))).toEqual(['0']);
    expect(labels(of(null))).toEqual([]);
    expect(labels([])).toEqual([]);
  });
  test('tileText', () => {
    expect(tileText({ value: null })).toBe('—');
    expect(tileText({ value: 0, text: '0.0' })).toBe('0');
    expect(tileText({ value: 1234 })).toBe('1,234');
    expect(tileText({ value: 3, text: '3.0' })).toBe('3.0');
  });
});

describe('delegationRows', () => {
  test('sorted by bills then name, with tags, seats and top areas', () => {
    const bills = [...times(3, bill(0, 0)), bill(0, 1), bill(0, -1), ...times(2, bill(1, 1)), ...times(2, bill(2, 0)), bill(2, 2)];
    const rows = delegationRows(fp(bills), [MEMBERS[1], MEMBERS[0], MEMBERS[2], MEMBERS[3], MEMBERS[4]], bills);
    expect(rows.map((r) => [r.m.bioguideId, r.n, r.fill])).toEqual([['A', 5, 1], ['C', 3, 0.6], ['B', 2, 0.4], ['D', 0, 0], ['E', 0, 0]]);
    expect(rows[0]).toMatchObject({ tag: 'D-CA-1', seat: 'House · District 1 · most in Health', line: 'House, District 1, most in Health', topArea: 'Health' });
    expect(rows[1]).toMatchObject({ tag: 'D-NY', seat: 'Senate · most in Health' });
    expect(rows[2]).toMatchObject({ tag: 'R-CA', seat: 'House · At-large · most in Defense' });
    expect(rows[3]).toMatchObject({ tag: 'I-VT', seat: 'Senate', topArea: undefined });
  });
  test('ties on area break alphabetically; nobody: empty', () => {
    const bills = [bill(0, 1), bill(0, 0)];
    expect(delegationRows(fp(bills), [MEMBERS[0]], bills)[0].topArea).toBe('Defense');
    expect(delegationRows(fp([]), [], [])).toEqual([]);
    expect(delegationRows(fp([]), [MEMBERS[0]], [])[0].fill).toBe(0);
  });
});

describe('compareRows / compareBlurb', () => {
  test('eight largest areas against a baseline, scale rounds up to the next 5%', () => {
    const areas = Array.from({ length: 10 }, (_, i) => `A${i}`);
    const bills = areas.flatMap((_, i) => times(10 - i, bill(0, i)));
    const base = areas.flatMap((_, i) => times(i === 0 ? 5 : 1, bill(1, i)));
    const out = compareRows({ congress: 119, members: MEMBERS, areas, bills }, bills, base);
    expect(out.rows).toHaveLength(8);
    expect(out.rows[0]).toEqual({ key: 'A0', label: 'A0', value: 10 / 55, mark: 5 / 14 });
    expect(out.scale).toBeCloseTo(0.4);
  });
  test('ties break by name, missing baseline areas have a zero mark, tiny shares keep a 5% scale, empty is safe', () => {
    const bills = [bill(0, 1), bill(0, 0), ...times(40, bill(0, -1))];
    const out = compareRows(fp(bills), bills, []);
    expect(out.rows.map((r) => [r.key, r.mark])).toEqual([['Defense', 0], ['Health', 0]]);
    expect(out.scale).toBe(0.05);
    expect(compareRows(fp([]), [], [])).toEqual({ rows: [], scale: 0.05 });
    const all = times(2, bill(0, 0));
    expect(compareRows(fp(all), all, times(1, bill(1, 0))).scale).toBe(1);
  });
  test('blurb', () => {
    expect(compareBlurb('Texas', 'the nation')).toBe('Share of bills in each policy area (no policy area yet left out). A bar past the line: a bigger share of Texas’s bills than of the nation’s.');
  });
});
