import { getApiOrigin } from '@congress/api/base';
import { STATES, type PartyKey } from './format';
import type { Stage } from './status';

// The legislative fingerprint of a Congress (/fingerprint/{congress}): one aggregate per
// Congress, built server-side from every member's sponsored legislation
// (internal/server/fingerprint.go; its structs mirror these types, keep them in step).
// Every scope (party, state, party in a state, chamber) is a cut of it, made here.

export const FIRST_CONGRESS = 93; // server.FirstFingerprintCongress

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
  /** stageFromLatest of the bill's latest action (computed in Go). */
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

// One aggregate per Congress for the session: the views remount on every scope change
// (they're keyed on it), and the payload is a few MB.
const loaded = new Map<number, { data: Fingerprint; at: number }>();

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))), { once: true });
  });

// Load a Congress's aggregate, polling while the server builds it (onProgress gets each
// 202). fresh asks the server to rebuild it from fresh upstream data.
export async function loadFingerprint(
  congress: number,
  { fresh = false, signal, onProgress }: { fresh?: boolean; signal?: AbortSignal; onProgress?: (p: FPPending) => void } = {},
): Promise<{ data: Fingerprint; at: number }> {
  const hit = loaded.get(congress);
  if (hit && !fresh) return hit;
  for (let first = true; ; first = false) {
    // No cache: 'no-store' here: browsers then send Cache-Control: no-cache. The route
    // answers no-store anyway, and rebuilds only on ?fresh=1.
    const res = await fetch(`${getApiOrigin()}/api/fingerprint/${congress}${fresh && first ? '?fresh=1' : ''}`, { signal });
    if (res.status === 202) {
      onProgress?.((await res.json()) as FPPending);
      await sleep(2000, signal);
      continue;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Request failed (${res.status})`);
    }
    const out = { data: (await res.json()) as Fingerprint, at: Number(res.headers.get('X-Fetched-At')) || Date.now() };
    loaded.set(congress, out);
    return out;
  }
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
