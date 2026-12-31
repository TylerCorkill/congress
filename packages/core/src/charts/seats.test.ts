import { describe, expect, test } from '@jest/globals';
import { partyTotalsOf, type PartyTotals, type VoteCast, type VoteMember } from '../votes';
import type { Mark } from './scene';
import { hasYesOrNo, seatLegend, seatScene, seatTable } from './seats';

const row = (party: PartyTotals['party'], yes = 0, no = 0, nv = 0, present = 0): PartyTotals => ({ party, yes, no, present, nv });
const members = (party: string, vote: VoteCast, n: number): VoteMember[] => Array.from({ length: n }, () => ({ name: 'x', party, state: 'OH', vote }));
type Circle = Extract<Mark, { kind: 'circle' }>;
const circles = (rows: PartyTotals[], w = 720) => seatScene(rows, w).marks as Circle[];
const half = (c: Circle) => (c.style?.strokeWidth ?? 0) / 2;
/** A circle as "colour kind". */
const look = (c: Circle) => (c.style?.stroke ? `${c.style.stroke} ${c.style.fill === 'none' ? 'no' : 'yes'}` : 'gray');

function expectInside(rows: PartyTotals[], w: number) {
  const { h } = seatScene(rows, w);
  for (const c of circles(rows, w)) {
    const out = c.r + half(c);
    expect(c.cx - out).toBeGreaterThanOrEqual(0);
    expect(c.cx + out).toBeLessThanOrEqual(w);
    expect(c.cy - out).toBeGreaterThanOrEqual(0);
    expect(c.cy + out).toBeLessThanOrEqual(h);
  }
}

describe('seat scene', () => {
  test.each([
    [100, 358],
    [100, 720],
    [435, 358],
    [435, 720],
  ])('%i seats at width %i neither overlap nor leave the box', (n, w) => {
    // All yes, so every circle has its full size.
    const rows = [row('D', n)];
    const all = circles(rows, w);
    expect(all).toHaveLength(n);
    const close = all.flatMap((a, i) =>
      all.slice(i + 1).flatMap((b) => {
        const gap = Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.r + b.r + half(a) + half(b));
        return gap < 0 ? [{ a: [a.cx, a.cy], b: [b.cx, b.cy], gap }] : [];
      }),
    );
    expect(close).toEqual([]);
    expectInside(rows, w);
  });

  test('has no seats, or one', () => {
    expect(seatScene([], 358)).toMatchObject({ w: 358, marks: [], targets: [], label: 'No member votes.' });
    expect(circles([row('R', 1)])).toHaveLength(1);
    expectInside([row('R', 1)], 358);
  });

  test('draws exactly one circle per member at every size', () => {
    for (let n = 0; n <= 600; n++) expect(circles([row('D', n)])).toHaveLength(n);
  });

  test('scales the box, radius and stroke with the width, by the number of seats', () => {
    expect(seatScene([row('D', 200)], 1440)).toMatchObject({ w: 1440, h: 736 });
    expect(circles([row('D', 200)])[0]).toMatchObject({ cx: 170, cy: 352, r: 11, style: { strokeWidth: 3.4 } });
    expect(circles([row('D', 201)], 360)[0]).toMatchObject({ cx: 95, cy: 176, r: 2.8, style: { strokeWidth: 1.2 } });
  });

  test('counts by party and vote equal the totals, with an absent party and present members', () => {
    const rows = partyTotalsOf([
      ...members('D', 'Yes', 5),
      ...members('D', 'No', 3),
      ...members('D', 'Present', 2),
      ...members('D', 'Not Voting', 1),
      ...members('R', 'Yes', 4),
      ...members('R', 'No', 6),
    ]);
    const count: Record<string, number> = {};
    for (const c of circles(rows)) count[look(c)] = (count[look(c)] ?? 0) + 1;
    expect(count).toEqual({ 'var(--dem) yes': 5, 'var(--dem) no': 3, gray: 3, 'var(--rep) yes': 4, 'var(--rep) no': 6 });
  });

  test('seats D, I, R from the left, gray dots at the outer ends, unknown parties as Independent', () => {
    const rows = partyTotalsOf([
      ...members('R', 'Not Voting', 1),
      ...members('R', 'No', 1),
      ...members('R', 'Yes', 1),
      ...members('', 'Yes', 1),
      ...members('X', 'No', 1),
      ...members('ID', 'Present', 1),
      ...members('D', 'Yes', 1),
      ...members('D', 'No', 1),
      ...members('D', 'Present', 1),
    ]);
    const all = circles(rows);
    expect(all.map(look)).toEqual(['gray', 'var(--dem) no', 'var(--dem) yes', 'gray', 'var(--ind) no', 'var(--ind) yes', 'var(--rep) yes', 'var(--rep) no', 'gray']);
    expect(all[0]).toMatchObject({ r: 11 / 2.1, style: { fill: 'var(--muted)' } });
    expect(all[0].style).not.toHaveProperty('stroke');
    expect(all[1].style).toEqual({ fill: 'none', stroke: 'var(--dem)', strokeWidth: 3.4 });
  });
});

const rows = [row('D', 200, 10, 3), row('R', 5, 210, 3)];
const withPresent = [row('D', 2, 1, 0, 1), row('I', 0, 0, 0, 2), row('R', 1, 0, 0)];

describe('label', () => {
  const intro = 'grouped by party. Filled circles voted yes, outlined circles voted no, small gray dots';

  test('counts each party present', () => {
    expect(seatScene(rows, 720).label).toBe(`431 members, one circle each, ${intro} did not vote. Democrats: 200 yes, 10 no, 3 not voting. Republicans: 5 yes, 210 no, 3 not voting.`);
  });

  test('says who voted present, leaving out empty parties', () => {
    expect(seatScene(withPresent, 720).label).toBe(
      `7 members, one circle each, ${intro} did not vote or voted present. Democrats: 2 yes, 1 no, 0 not voting, 1 present. Independents: 0 yes, 0 no, 0 not voting, 2 present. Republicans: 1 yes, 0 no, 0 not voting.`,
    );
    expect(seatScene([row('D'), row('R', 1)], 720).label).toBe(`1 member, one circle each, ${intro} did not vote. Republicans: 1 yes, 0 no, 0 not voting.`);
  });
});

describe('legend', () => {
  test('names only the groups present, yes before no', () => {
    expect(seatLegend(rows)).toEqual([
      { color: 'var(--dem)', text: 'Democrat, yes' },
      { color: 'var(--dem)', text: 'Democrat, no', shape: 'ring' },
      { color: 'var(--rep)', text: 'Republican, yes' },
      { color: 'var(--rep)', text: 'Republican, no', shape: 'ring' },
      { color: 'var(--muted)', text: 'Not voting' },
    ]);
    expect(seatLegend(withPresent).map((l) => l.text)).toEqual(['Democrat, yes', 'Democrat, no', 'Republican, yes', 'Present']);
    expect(seatLegend([row('I', 0, 1)])).toEqual([{ color: 'var(--ind)', text: 'Independent, no', shape: 'ring' }]);
    expect(seatLegend([])).toEqual([]);
  });
});

describe('table', () => {
  test('lists the larger party first, then the total', () => {
    expect(seatTable(rows)).toEqual({
      caption: 'Votes by party',
      columns: ['Party', 'Yes', 'No', 'Not voting'],
      rows: [
        ['Republican', 5, 210, 3],
        ['Democratic', 200, 10, 3],
        ['Total', 205, 220, 6],
      ],
      numeric: [false, true, true, true],
    });
  });

  test('adds a Present column when someone voted present', () => {
    expect(seatTable(withPresent)).toMatchObject({
      columns: ['Party', 'Yes', 'No', 'Present', 'Not voting'],
      rows: [
        ['Democratic', 2, 1, 1, 0],
        ['Independent', 0, 0, 2, 0],
        ['Republican', 1, 0, 0, 0],
        ['Total', 3, 1, 3, 0],
      ],
      numeric: [false, true, true, true, true],
    });
  });

  test('puts Republicans first on a tie', () => {
    expect(seatTable([row('D', 1), row('I', 1), row('R', 1)]).rows.map((r) => r[0])).toEqual(['Republican', 'Democratic', 'Independent', 'Total']);
  });
});

test('hasYesOrNo', () => {
  expect(hasYesOrNo([])).toBe(false);
  expect(hasYesOrNo([row('D', 0, 0, 0, 3)])).toBe(false);
  expect(hasYesOrNo([row('D', 0, 0, 3), row('R', 0, 0, 2)])).toBe(false);
  expect(hasYesOrNo([row('D', 1)])).toBe(true);
  expect(hasYesOrNo([row('D', 0, 0, 3), row('R', 0, 1)])).toBe(true);
});
