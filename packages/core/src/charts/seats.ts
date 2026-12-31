import { plural, PARTY_NAME, type PartyKey } from '../format';
import type { PartyTotals } from '../votes';
import { r1, type Color, type DataTable, type LegendItem, type Mark, type Scene } from './scene';

// The seat chart of a roll call: one circle per member in a half circle, grouped by party.
// Filled circles voted yes, outlined circles no, and small gray dots did neither. The
// geometry is the design system's SeatChart: a 720×368 box scaled to the width.

const W = 720;
const H = 368;
const CX = 360;
const CY = 352;

const GRAY = 'var(--muted)';
const COLOR: Record<PartyKey, Color> = { D: 'var(--dem)', I: 'var(--ind)', R: 'var(--rep)' };
/** Left to right across the half circle, and the order of the legend and label. */
const ORDER: PartyKey[] = ['D', 'I', 'R'];
const MEMBER: Record<PartyKey, string> = { D: 'Democrat', I: 'Independent', R: 'Republican' };

type Seat = { party: PartyKey; kind: 'yes' | 'no' | 'gray' };

const total = (t: PartyTotals) => t.yes + t.no + t.present + t.nv;
/** The parties with any member, in ORDER. */
const present = (rows: PartyTotals[]) => ORDER.flatMap((p) => rows.filter((t) => t.party === p && total(t) > 0));

/** Every member in seating order. The minority side of the aisle runs gray, no, yes and the
 *  Republicans yes, no, gray, so the gray dots sit at the outer ends. */
const seatsOf = (rows: PartyTotals[]): Seat[] =>
  present(rows).flatMap((t) => {
    const runs: [Seat['kind'], number][] = [
      ['yes', t.yes],
      ['no', t.no],
      ['gray', t.nv + t.present],
    ];
    if (t.party !== 'R') runs.reverse();
    return runs.flatMap(([kind, n]) => Array.from({ length: n }, (): Seat => ({ party: t.party, kind })));
  });

/** n positions in the base box, left to right by angle, the inner row first on ties. Each
 *  row's share of the seats is proportional to its radius. */
function positions(n: number, big: boolean) {
  const radii = Array.from({ length: big ? 11 : 4 }, (_, i) => (big ? 170 + i * 17 : 190 + i * 38));
  const sum = radii.reduce((a, b) => a + b, 0);
  const per = radii.map((radius) => Math.round((n * radius) / sum));
  per[per.length - 1] += n - per.reduce((a, b) => a + b, 0);
  return radii
    .flatMap((radius, i) => Array.from({ length: per[i] }, (_, j) => ({ angle: Math.PI * (1 - j / Math.max(1, per[i] - 1)), radius })))
    .sort((a, b) => b.angle - a.angle || a.radius - b.radius);
}

function seatLabel(rows: PartyTotals[]) {
  const parties = present(rows);
  if (!parties.length) return 'No member votes.';
  const members = parties.reduce((n, t) => n + total(t), 0);
  const gray = parties.some((t) => t.present) ? 'did not vote or voted present' : 'did not vote';
  const counts = parties.map((t) => `${PARTY_NAME[t.party]}: ${t.yes} yes, ${t.no} no, ${t.nv} not voting${t.present ? `, ${t.present} present` : ''}.`);
  return `${plural(members, 'member')}, one circle each, grouped by party. Filled circles voted yes, outlined circles voted no, small gray dots ${gray}. ${counts.join(' ')}`;
}

export function seatScene(rows: PartyTotals[], w: number): Scene {
  const seats = seatsOf(rows);
  const big = seats.length > 200;
  const k = w / W;
  const r = (big ? 5.6 : 11) * k;
  const strokeWidth = (big ? 2.4 : 3.4) * k;
  const marks = positions(seats.length, big).map(({ angle, radius }, i): Mark => {
    const { party, kind } = seats[i];
    const at = { kind: 'circle' as const, cx: r1((CX + radius * Math.cos(angle)) * k), cy: r1((CY - radius * Math.sin(angle)) * k) };
    if (kind === 'gray') return { ...at, r: r / 2.1, style: { fill: GRAY } };
    const color = COLOR[party];
    return { ...at, r, style: { fill: kind === 'yes' ? color : 'none', stroke: color, strokeWidth } };
  });
  return { w, h: H * k, label: seatLabel(rows), marks, targets: [] };
}

export function seatLegend(rows: PartyTotals[]): LegendItem[] {
  const parties = present(rows);
  return [
    ...parties.flatMap((t) => [
      ...(t.yes ? [{ color: COLOR[t.party], text: `${MEMBER[t.party]}, yes` }] : []),
      ...(t.no ? [{ color: COLOR[t.party], text: `${MEMBER[t.party]}, no`, shape: 'ring' as const }] : []),
    ]),
    ...(parties.some((t) => t.nv) ? [{ color: GRAY, text: 'Not voting' }] : []),
    ...(parties.some((t) => t.present) ? [{ color: GRAY, text: 'Present' }] : []),
  ];
}

const ADJECTIVE: Record<PartyKey, string> = { D: 'Democratic', I: 'Independent', R: 'Republican' };
/** Breaks a tie between parties of one size: Republicans first. */
const TIE: PartyKey[] = ['R', 'D', 'I'];

export function seatTable(rows: PartyTotals[]): DataTable {
  const parties = present(rows).sort((a, b) => total(b) - total(a) || TIE.indexOf(a.party) - TIE.indexOf(b.party));
  const withPresent = parties.some((t) => t.present);
  const columns = ['Party', 'Yes', 'No', ...(withPresent ? ['Present'] : []), 'Not voting'];
  const cells = (t: PartyTotals) => [t.yes, t.no, ...(withPresent ? [t.present] : []), t.nv];
  const sums = columns.slice(1).map((_, i) => parties.reduce((n, t) => n + cells(t)[i], 0));
  return {
    caption: 'Votes by party',
    columns,
    rows: [...parties.map((t) => [ADJECTIVE[t.party], ...cells(t)]), ['Total', ...sums]],
    numeric: columns.map((_, i) => i > 0),
  };
}

/** Whether anyone voted yes or no; without one the pages leave the chart out. */
export const hasYesOrNo = (rows: PartyTotals[]) => rows.some((t) => t.yes > 0 || t.no > 0);
