import { areaCounts, memberListFilling, NO_AREA, STATE_GRID, stateName, type Fingerprint, type FPBill, type FPItem, type FPMember } from '../fingerprint';
import { PARTY_NAME, PARTY_ONE, type PartyKey } from '../format';
import type { Tile } from './viz';

// The legislative fingerprint's chart data, shared by a member's page and the group pages
// (/fingerprint/{congress}): the treemap's tiles and the panels' rows (by party, share of
// each area, by state, delegation, comparison). The counting is in ../fingerprint.ts.

export const PARTY_COLOR: Record<PartyKey, string> = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' };
export const sharePct = (f: number) => `${Math.round(f * 100)}%`;
const pctOf = (n: number, total: number) => `${Math.round((n / Math.max(1, total)) * 100)}%`;

export function areaTiles(items: FPItem[], { split = false, scopeNote }: { split?: boolean; scopeNote: string }): Tile[] {
  return areaCounts(items).map(([name, c]) => ({
    key: name,
    name,
    n: c.n,
    split: split ? { D: c.D, R: c.R, I: c.I } : undefined,
    tip: [
      { head: [{ b: name }] },
      { text: `${c.n.toLocaleString()} bill${c.n === 1 ? '' : 's'} · ${pctOf(c.n, items.length)} of ${scopeNote}` },
      ...(split ? [{ text: `D ${c.D.toLocaleString()} · R ${c.R.toLocaleString()}${c.I ? ` · I ${c.I.toLocaleString()}` : ''}` }] : []),
      { hint: 'Click to list them' },
    ],
  }));
}

// Bill counts by policy area name, "No policy area yet" left out.
function byArea(fp: Fingerprint, bills: FPBill[]) {
  const m = new Map<string, number>();
  for (const b of bills) if (b.area >= 0) m.set(fp.areas[b.area], (m.get(fp.areas[b.area]) || 0) + 1);
  return m;
}

/** Whole Congress, by party: Democrats against Republicans in the ten largest areas (DivergingBars rows). */
export function byPartyRows(fp: Fingerprint, bills: FPBill[]) {
  const by: Record<PartyKey, Map<string, number>> = { D: new Map(), R: new Map(), I: new Map() };
  for (const b of bills) {
    if (b.area < 0) continue;
    const m = by[fp.members[b.member].party];
    m.set(fp.areas[b.area], (m.get(fp.areas[b.area]) || 0) + 1);
  }
  const top = [...byArea(fp, bills)].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return {
    rows: top.map(([name]) => ({ key: name, label: name, left: by.D.get(name) || 0, right: by.R.get(name) || 0 })),
    /** Bills Independents sponsored (not in the rows). */
    independents: bills.filter((b) => fp.members[b.member].party === 'I').length,
  };
}

/** DivergingBars' scale: the largest count either side, and a bar's width as a fraction. */
export const divergingScale = (rows: { left: number; right: number }[]) => {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.left, r.right)));
  return (n: number) => (n ? Math.max(0.008, n / max) : 0);
};

/** A party: its share of each area with at least 20 bills (ShareBars rows, marked at half). */
export function shareOfAreasRows(fp: Fingerprint, bills: FPBill[], all: FPBill[]) {
  const mine = byArea(fp, bills);
  // Areas with too few bills say little about a party's share.
  return [...byArea(fp, all)]
    .filter(([, n]) => n >= 20)
    .map(([name, n]) => ({ key: name, label: name, value: (mine.get(name) || 0) / n, mark: 0.5 }))
    .sort((a, b) => b.value - a.value);
}

/** ShareBars' position of a share on a bar that stands for `scale` (0 to 1). */
export const shareAt = (f: number, scale = 1) => Math.min(1, Math.max(0, f) / scale);

export type StateTileData = { code: string; col: number; row: number; value: number | null; text?: string; label: string; href?: string; current?: boolean };

/** By state: one tile per state, bills per member (or in total) of its delegation. */
export function stateTiles(fp: Fingerprint, members: FPMember[], bills: FPBill[], party: PartyKey | '', measure: 'per' | 'total', stateHref: (s: string) => string): StateTileData[] {
  const served = new Map<string, number>();
  for (const m of members) served.set(m.state, (served.get(m.state) || 0) + 1);
  const count = new Map<string, number>();
  for (const b of bills) {
    const st = fp.members[b.member].state;
    count.set(st, (count.get(st) || 0) + 1);
  }
  const who = party ? PARTY_NAME[party] : 'members';
  const one = party ? PARTY_ONE[party] : 'member';
  const none = memberListFilling(fp) ? `no ${who} listed yet` : `no ${who} in the delegation`;
  return Object.entries(STATE_GRID).map(([code, [col, row]]) => {
    const n = count.get(code) || 0;
    const people = served.get(code) || 0;
    const per = people ? n / people : null;
    const value = measure === 'per' ? per : people ? n : null;
    const text = value == null ? undefined : measure === 'per' ? (per! >= 10 ? Math.round(per!).toString() : per!.toFixed(1)) : n.toLocaleString();
    const label = people
      ? `${stateName(code)}: ${n.toLocaleString()} bill${n === 1 ? '' : 's'} from ${people} ${people === 1 ? one : who}, ${(n / people).toFixed(1)} per member`
      : `${stateName(code)}: ${none}`;
    return { code, col, row, value, text, label, href: stateHref(code) };
  });
}

/** The tile map's five neutral steps (--scale-1 to 5), and the text on each. */
export const STATE_STEPS: [fill: string, text: string][] = [1, 2, 3, 4, 5].map((n) => [`var(--scale-${n})`, `var(--on-scale-${n < 4 ? 'low' : 'high'})`]);

/** Where the five groups cut, by rank among the values above 0. */
const STATE_CUTS = [0.2, 0.45, 0.7, 0.9];

/** What a tile shows: a dash for no data, 0 for none, else its text. */
export const tileText = ({ value, text }: Pick<StateTileData, 'value' | 'text'>) => (value == null ? '—' : value === 0 ? '0' : (text ?? value.toLocaleString('en-US')));

export type StateScale = {
  /** The group (0 to 4) of a value above 0; -1 for 0, which is outside them. */
  stepOf: (value: number) => number;
  /** 0 (step -1) if any tile has it, then each group with states: its lowest and highest as the tiles show them. */
  legend: { step: number; label: string }[];
};

/**
 * Both state maps' shading and legend. Groups go by rank, so one outlier, such as a lone
 * delegate, doesn't wash out the rest; equal values always share a group.
 */
export function stateScale(tiles: Pick<StateTileData, 'value' | 'text'>[]): StateScale {
  const counted = tiles.filter((t) => (t.value ?? 0) > 0).sort((a, b) => a.value! - b.value!);
  const cuts = STATE_CUTS.map((f) => counted[Math.floor(counted.length * f)]?.value ?? 0);
  const stepOf = (value: number) => (value > 0 ? cuts.filter((c) => value >= c).length : -1);
  const legend = STATE_STEPS.flatMap((_, step) => {
    const group = counted.filter((t) => stepOf(t.value!) === step);
    if (!group.length) return [];
    const [low, high] = [tileText(group[0]), tileText(group[group.length - 1])];
    return [{ step, label: low === high ? low : `${low} to ${high}` }];
  });
  if (tiles.some((t) => t.value === 0)) legend.unshift({ step: -1, label: '0' });
  return { stepOf, legend };
}

/** A state's delegation: each member's bill count and top area, most first. */
export function delegationRows(fp: Fingerprint, members: FPMember[], bills: FPBill[]) {
  const idx = new Map(fp.members.map((m, i) => [m.bioguideId, i]));
  const per = new Map<number, FPBill[]>();
  for (const b of bills) per.set(b.member, [...(per.get(b.member) || []), b]);
  const rows = members
    .map((m) => {
      const list = per.get(idx.get(m.bioguideId)!) || [];
      const areas = byArea(fp, list);
      const topArea = [...areas].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
      const place = m.chamber === 'Senate' ? ['Senate'] : ['House', m.district ? `District ${m.district}` : 'At-large'];
      const most = topArea ? [`most in ${topArea}`] : [];
      return {
        m,
        n: list.length,
        topArea,
        tag: [m.party, m.state, m.chamber === 'House' && m.district ? m.district : null].filter(Boolean).join('-'),
        seat: [...place, ...most].join(' · '),
        /** `seat` with commas, for the redesigned lists. */
        line: [...place, ...most].join(', '),
      };
    })
    .sort((a, b) => b.n - a.n || a.m.name.localeCompare(b.m.name));
  const max = Math.max(1, ...rows.map((r) => r.n));
  return rows.map((r) => ({ ...r, fill: r.n / max }));
}

/** A state compared with a baseline: its eight largest areas' shares against the baseline's. */
export function compareRows(fp: Fingerprint, bills: FPBill[], base: FPBill[]) {
  const mine = byArea(fp, bills);
  const theirs = byArea(fp, base);
  const rows = [...mine]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([name, n]) => ({ key: name, label: name, value: n / Math.max(1, bills.length), mark: (theirs.get(name) || 0) / Math.max(1, base.length) }));
  // A full bar is the next 5% above the largest share either way.
  const scale = Math.min(1, Math.ceil(Math.max(0.05, ...rows.flatMap((r) => [r.value, r.mark])) * 20) / 20);
  return { rows, scale };
}

export const compareBlurb = (who: string, against: string) =>
  `Share of bills in each policy area (${NO_AREA.toLowerCase()} left out). A bar past the line: a bigger share of ${who}’s bills than of ${against}’s.`;
