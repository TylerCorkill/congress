import type { SponsoredItem } from '@congress/api/types';
import { congressFirstYear, currentCongress, STATES, type PartyKey } from './format';
import { stageFromLatest, type Stage } from './status';

// The legislative fingerprint of a Congress (/fingerprint/{congress}): one aggregate per
// Congress, built server-side from every member's sponsored legislation
// (apps/web/lib/server/fingerprint.ts, which builds these types).
// Every scope (party, state, party in a state, chamber) is a cut of it, made here. Pure
// and server-safe; the loader (loadFingerprint) is in views/fingerprint.ts.

export const FIRST_CONGRESS = 93;

export type FPMember = {
  bioguideId: string;
  /** "Wyden, Ron" */
  name: string;
  party: PartyKey;
  /** Two-letter code ('' if congress.gov's state name wasn't recognized). */
  state: string;
  /** The chamber they sat in during this Congress (their last term in it). */
  chamber: 'House' | 'Senate';
  district: number | null;
};

export type FPBill = {
  /** Index into members. */
  member: number;
  /** Lower case: hr, s, hres, ... */
  type: string;
  number: string;
  title: string;
  /** Index into areas; -1 when congress.gov hasn't assigned one yet. */
  area: number;
  /** stageFromLatest of the bill's latest action (computed by the server). */
  stage: Stage;
  /** YYYY-MM-DD */
  introduced: string;
};

export type Fingerprint = { congress: number; members: FPMember[]; areas: string[]; bills: FPBill[] };
/** The 202 answer while the server builds the aggregate. */
export type FPPending = { building: true; done: number; total: number };

export type FPChamber = '' | 'house' | 'senate';
export type FPParty = '' | PartyKey;
export type FPScope = { party: FPParty; state: string; chamber: FPChamber };

export const NO_AREA = 'No policy area yet';
export const areaName = (fp: Fingerprint, b: FPBill) => (b.area >= 0 ? fp.areas[b.area] : NO_AREA);
// Whether a Congress that has just begun may still be missing members from congress.gov's
// list: in its first two months, with fewer listed than the seats (less a few vacancies).
// Until then nothing can say how many served or that a whole delegation did anything.
export const memberListFilling = (fp: Fingerprint, now = Date.now()) =>
  fp.congress === currentCongress(now) && now < Date.UTC(congressFirstYear(fp.congress), 2, 3) && fp.members.length < 530;

// A bill's chamber is its type's: hr, hres, ... House; s, sres, ... Senate.
export const billChamber = (b: FPBill): 'house' | 'senate' => (b.type.startsWith('s') ? 'senate' : 'house');

// The members and bills in a scope. Members are cut by their chamber in the Congress,
// bills by their own (a member who moved from the House to the Senate keeps their
// House bills under House).
export function cut(fp: Fingerprint, s: FPScope) {
  const inScope = (m: FPMember) => (!s.party || m.party === s.party) && (!s.state || m.state === s.state);
  const members = fp.members.filter((m) => inScope(m) && (!s.chamber || m.chamber.toLowerCase() === s.chamber));
  const bills = fp.bills.filter((b) => inScope(fp.members[b.member]) && (!s.chamber || billChamber(b) === s.chamber));
  return { members, bills };
}

// ---------- counting (shared by a member's fingerprint and the group pages) ----------

// One bill, as the fingerprint counts it.
export type FPItem = { area: string; stage: Stage; introduced: string; party?: PartyKey; congress?: number };

// Where a bill stands, grouped for "Where they stand".
export const REACH: [key: string, label: string, color: string][] = [
  ['Law', 'Became law', 'var(--text)'],
  ['To President', 'Sent to the President', 'var(--mark)'],
  ['Passed', 'Passed a chamber', 'var(--mark)'],
  ['Committee', 'In committee', 'var(--mark)'],
  ['Introduced', 'Introduced only', 'var(--mark)'],
  ['Stopped', 'Vetoed or failed', 'var(--mark)'],
];
export const reachOf = (stage: Stage) =>
  stage === 'Passed House' || stage === 'Passed Senate' ? 'Passed' : stage === 'Vetoed' || stage === 'Failed' ? 'Stopped' : stage;
// Passed at least one chamber (the totals' "Passed a chamber" is these three groups).
export const PASSED = new Set(['Law', 'To President', 'Passed']);

export const areaOf = (b: SponsoredItem) => b.policyArea?.name || 'No policy area yet';
export const itemOf = (b: SponsoredItem): FPItem => ({ area: areaOf(b), stage: stageFromLatest(b.latestAction, String(b.type ?? '')), introduced: String(b.introducedDate || ''), congress: b.congress ?? undefined });

// Counts by policy area, largest first, with the party split when asked for.
export function areaCounts(items: FPItem[]) {
  const m = new Map<string, { n: number; D: number; R: number; I: number }>();
  for (const b of items) {
    const c = m.get(b.area) || { n: 0, D: 0, R: 0, I: 0 };
    c.n++;
    if (b.party) c[b.party]++;
    m.set(b.area, c);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
}

// Bills introduced in each month of the Congress, up to now.
export function monthBuckets(items: FPItem[], congress: number, now: number) {
  const first = congressFirstYear(congress);
  const months = Array.from({ length: 24 }, (_, i) => ({ t: Date.UTC(first + Math.floor(i / 12), i % 12, 1), n: 0 }));
  for (const b of items) {
    const i = (Number(b.introduced.slice(0, 4)) - first) * 12 + Number(b.introduced.slice(5, 7)) - 1;
    if (months[i]) months[i].n++;
  }
  return months.slice(0, months.findLastIndex((m) => m.t <= now) + 1);
}

// Bills introduced in each Congress, oldest to newest, with every Congress in the span (so
// gaps in service show as empty slots).
export function congressBuckets(items: FPItem[]) {
  const per = new Map<number, number>();
  for (const b of items) if (b.congress) per.set(b.congress, (per.get(b.congress) || 0) + 1);
  if (!per.size) return [];
  const lo = Math.min(...per.keys());
  const hi = Math.max(...per.keys());
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ congress: lo + i, n: per.get(lo + i) || 0 }));
}

export function reachRows(items: FPItem[], keepEmpty = false) {
  const counts = new Map<string, number>();
  for (const b of items) counts.set(reachOf(b.stage), (counts.get(reachOf(b.stage)) || 0) + 1);
  return REACH.map(([key, label, color]) => ({ key, label, color, n: counts.get(key) || 0 })).filter((r) => keepEmpty || r.n || ['Law', 'Passed'].includes(r.key));
}

// ---------- the state tile map ----------

// Each state's cell in a 12 × 8 tile grid [column, row], DC included; the territories
// with delegates sit along the bottom row.
export const STATE_GRID: Record<string, [number, number]> = {
  AK: [1, 1], ME: [12, 1], VT: [11, 2], NH: [12, 2],
  WA: [2, 3], ID: [3, 3], MT: [4, 3], ND: [5, 3], MN: [6, 3], IL: [7, 3], WI: [8, 3], MI: [9, 3], NY: [10, 3], RI: [11, 3], MA: [12, 3],
  OR: [2, 4], NV: [3, 4], WY: [4, 4], SD: [5, 4], IA: [6, 4], IN: [7, 4], OH: [8, 4], PA: [9, 4], NJ: [10, 4], CT: [11, 4],
  CA: [2, 5], UT: [3, 5], CO: [4, 5], NE: [5, 5], MO: [6, 5], KY: [7, 5], WV: [8, 5], VA: [9, 5], MD: [10, 5], DE: [11, 5],
  AZ: [3, 6], NM: [4, 6], KS: [5, 6], AR: [6, 6], TN: [7, 6], NC: [8, 6], SC: [9, 6], DC: [10, 6],
  OK: [5, 7], LA: [6, 7], MS: [7, 7], AL: [8, 7], GA: [9, 7],
  HI: [1, 8], AS: [2, 8], GU: [3, 8], MP: [4, 8], TX: [5, 8], FL: [10, 8], PR: [11, 8], VI: [12, 8],
};
export const stateName = (code: string) => STATES[code] || code;
