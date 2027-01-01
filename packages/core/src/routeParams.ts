import { isCollectionKey, type CollectionKey } from './browse/keys';
import { FIRST_CONGRESS, type FPChamber, type FPParty, type FPScope } from './fingerprint';
import { type BillChamber, type BillType, currentCongress, isBillChamber, isBillType, PAGE_SIZE, STATES, typeInChamber } from './format';
import { num, str, validId, type SearchParams } from './params';

// What every route accepts: its path params and query, validated and parsed into a view's
// props. Pure and server-safe (no hooks), so Next's server pages call these, and the
// native screens call the same ones on Expo Router's params. A parser returns null where
// the route doesn't exist (the web page calls notFound()). `key` is what the view is
// keyed on, so it remounts when the record or filters change.

/** Path params: Next's are strings; Expo Router's may be string[] (catch-alls). */
export type PathParams = Record<string, string | string[] | undefined>;
const p1 = (p: PathParams, k: string) => str(p, k);

// ---------- lists ----------

export type BillsParams = { congress: number; chamber: '' | BillChamber; type: string; sort: string; offset: number; from: string; to: string; limit: number };
export const BILL_LIMITS = [20, 50, 100];
const isDay = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : '');

// /?congress=&chamber=&type=&sort=&from=&to=&limit=&offset=. No chamber (or an unknown
// one) is Both. With a chamber, the type is always one of its own: a hand-edited
// ?chamber=house&type=sjres reads as House joint resolutions.
export function parseBillsParams(sp: SearchParams): BillsParams {
  const limit = num(sp, 'limit', PAGE_SIZE);
  const c = str(sp, 'chamber').toLowerCase();
  const chamber = isBillChamber(c) ? c : ('' as const);
  const type = str(sp, 'type').toLowerCase();
  return {
    congress: num(sp, 'congress', currentCongress()),
    chamber,
    type: chamber ? typeInChamber(type, chamber) : type,
    sort: str(sp, 'sort'),
    offset: num(sp, 'offset'),
    from: isDay(str(sp, 'from')),
    to: isDay(str(sp, 'to')),
    limit: BILL_LIMITS.includes(limit) ? limit : PAGE_SIZE,
  };
}

export type MemberChamber = '' | 'house' | 'senate';
export type MemberParty = '' | 'D' | 'R' | 'I';
export type MemberStatus = '' | 'current' | 'former' | 'all';
export type MembersParams = { state: string; chamber: MemberChamber; party: MemberParty; status: MemberStatus; q: string; congress: number; offset: number };

// /members?state=&chamber=house|senate&party=D|R|I&current=true|false|all&q=&congress=&offset=
export function parseMembersParams(sp: SearchParams): MembersParams {
  const state = str(sp, 'state').toUpperCase();
  const chamber = str(sp, 'chamber');
  const party = str(sp, 'party').toUpperCase();
  const current = str(sp, 'current');
  return {
    state: STATES[state] ? state : '',
    chamber: chamber === 'house' || chamber === 'senate' ? chamber : '',
    party: (['D', 'R', 'I'].includes(party) ? party : '') as MemberParty,
    status: current === 'true' ? 'current' : current === 'false' ? 'former' : current === 'all' ? 'all' : '',
    q: str(sp, 'q').trim(),
    congress: Math.min(num(sp, 'congress', currentCongress()), currentCongress()),
    offset: num(sp, 'offset'),
  };
}

export type VotesParams = { chamber: '' | 'house' | 'senate'; congress: number; session: number; result: string; sort: string; offset: number };

// /votes?chamber=house|senate&congress=&session=&result=&sort=&offset=. Paging keeps the
// view (and the tallies it has loaded): the key leaves offset out.
export function parseVotesParams(sp: SearchParams): VotesParams & { key: string } {
  const chamber = str(sp, 'chamber');
  const session = num(sp, 'session', 0);
  const result = str(sp, 'result');
  const props = {
    chamber: (chamber === 'house' || chamber === 'senate' ? chamber : '') as VotesParams['chamber'],
    congress: Math.min(num(sp, 'congress', currentCongress()), currentCongress()),
    session: session === 1 || session === 2 ? session : 0,
    result: result === 'passed' || result === 'failed' ? result : '',
    sort: str(sp, 'sort') === 'margin' ? 'margin' : '',
  };
  return { ...props, offset: num(sp, 'offset'), key: JSON.stringify(props) };
}

// The Congress a page shows (?congress=, which the list's Congress picker writes), else the
// current one.
export function parseCongressParam(value: string | null | undefined): number {
  const c = Number(value);
  return Number.isInteger(c) && c >= FIRST_CONGRESS && c <= currentCongress() ? c : currentCongress();
}

// /search?q=&congress=: "go to a record" (the API has no full-text search). congress is the
// Congress unqualified numbers are read in. &show=titles&offset= is the full list of the bills
// whose titles match (useTitleMatches).
export const parseSearchParams = (sp: SearchParams): { q: string; congress: number; show?: 'titles'; offset?: number } => ({
  q: str(sp, 'q').slice(0, 300),
  congress: parseCongressParam(str(sp, 'congress')),
  ...(str(sp, 'show') === 'titles' ? { show: 'titles' as const, offset: num(sp, 'offset') } : {}),
});

export type FingerprintParams = { congress: number; scope: FPScope; area: string; offset: number };

// /fingerprint/{congress}?party=D|R|I&state=OR&chamber=house|senate&area=&offset=: a whole
// Congress, a party, a state's delegation or a party within a state. area (a policy area)
// and offset list that area's bills.
export function parseFingerprintRoute(p: PathParams, sp: SearchParams): (FingerprintParams & { key: string }) | null {
  const c = p1(p, 'congress');
  const congress = Number(c);
  if (!/^\d+$/.test(c) || congress < FIRST_CONGRESS || congress > currentCongress()) return null;
  const party = str(sp, 'party').toUpperCase();
  const state = str(sp, 'state').toUpperCase();
  const chamber = str(sp, 'chamber').toLowerCase();
  if ((party && !['D', 'R', 'I'].includes(party)) || (state && !STATES[state]) || (chamber && chamber !== 'house' && chamber !== 'senate')) return null;
  const scope = { party: party as FPParty, state, chamber: chamber as FPChamber };
  return { congress, scope, area: str(sp, 'area'), offset: num(sp, 'offset'), key: `${congress}|${party}|${state}|${chamber}` };
}

// /browse/{key}?congress=&{sub}=&offset=: one collection. Every query param is passed on
// flat; the key covers them all so per-page state (filter text, picked subset) resets.
export function parseCollectionRoute(p: PathParams, sp: SearchParams): { colKey: CollectionKey; params: Record<string, string>; key: string } | null {
  const colKey = p1(p, 'key');
  if (!isCollectionKey(colKey)) return null;
  const params = Object.fromEntries(Object.keys(sp).map((k) => [k, str(sp, k)]));
  // ?offset= goes to congress.gov: a whole number of records, or nothing.
  const offset = num(sp, 'offset');
  if (offset) params.offset = String(offset);
  else delete params.offset;
  return { colKey, params, key: `${colKey}?${new URLSearchParams(params)}` };
}

// ---------- records ----------

export const BILL_TABS = ['actions', 'cosponsors', 'votes', 'amendments', 'summaries', 'text', 'related'] as const;
export type BillTab = (typeof BILL_TABS)[number];
/** tab: left out when the address has none or an unknown one; each view has its own default. */
export type BillParams = { congress: number; type: BillType; number: number; tab?: BillTab };
// /bill/{congress}/{type}/{number}?tab=. The key leaves the tab out: changing it keeps the page.
export function parseBillRoute(p: PathParams, sp: SearchParams = {}): (BillParams & { key: string }) | null {
  const congress = Number(p1(p, 'congress'));
  const number = Number(p1(p, 'number'));
  const type = p1(p, 'type').toLowerCase();
  if (!Number.isInteger(congress) || !Number.isInteger(number) || !isBillType(type)) return null;
  const tab = BILL_TABS.find((t) => t === str(sp, 'tab'));
  return { congress, type, number, ...(tab ? { tab } : {}), key: `${congress}-${type}-${number}` };
}

export type MemberTab = 'sponsored' | 'cosponsored';
/** fp: the Congress the member's fingerprint shows (0 = their whole career). */
export type MemberParams = { id: string; tab: MemberTab; offset: number; fp: number };
export function parseMemberRoute(p: PathParams, sp: SearchParams): (MemberParams & { key: string }) | null {
  const id = p1(p, 'id');
  if (!validId(id)) return null;
  return { id: id.toUpperCase(), tab: str(sp, 'tab') === 'cosponsored' ? 'cosponsored' : 'sponsored', offset: num(sp, 'offset'), fp: num(sp, 'fp'), key: id };
}

// /vote/senate/{congress}/{session}/{roll}: senate.gov XML via /api/vote/senate; no API twin.
export function parseSenateVoteRoute(p: PathParams) {
  const [c, s, r] = [p1(p, 'congress'), p1(p, 'session'), p1(p, 'roll')];
  if (!/^\d+$/.test(c) || !/^[123]$/.test(s) || !/^\d+$/.test(r)) return null;
  return { congress: Number(c), session: Number(s), roll: Number(r), key: `${c}-${s}-${r}` };
}

export function parseHouseVoteRoute(p: PathParams) {
  const [c, s, r] = [p1(p, 'congress'), p1(p, 'session'), p1(p, 'roll')];
  if (!/^\d+$/.test(c) || !/^[12]$/.test(s) || !/^\d+$/.test(r)) return null;
  return { congress: Number(c), session: Number(s) as 1 | 2, roll: Number(r), key: `${c}-${s}-${r}` };
}

export function parseAmendmentRoute(p: PathParams) {
  const [c, t, n] = [p1(p, 'congress'), p1(p, 'type'), p1(p, 'number')];
  if (!validId(c, t, n) || !/^(hamdt|samdt|suamdt)$/i.test(t)) return null;
  return { congress: Number(c), type: t.toLowerCase(), number: n, key: `${c}-${t}-${n}` };
}

export function parseNominationRoute(p: PathParams) {
  const [c, id] = [p1(p, 'congress'), p1(p, 'id')];
  if (!validId(c, id)) return null;
  return { congress: Number(c), id, key: `${c}-${id}` };
}

// /treaty/{congress}/{number}[/{suffix}]
export function parseTreatyRoute(p: PathParams) {
  const [c, n] = [p1(p, 'congress'), p1(p, 'number')];
  const raw = p.suffix;
  const parts = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (!validId(c, n, ...parts) || parts.length > 1) return null;
  const suffix = parts[0];
  return { congress: Number(c), number: Number(n), suffix, key: `${c}-${n}-${suffix}` };
}

export type CommitteeChamber = 'house' | 'senate' | 'joint';
const committeeChamber = (s: string) => (/^(house|senate|joint)$/.test(s.toLowerCase()) ? (s.toLowerCase() as CommitteeChamber) : null);

// /committee/{chamber}/{code}?tab=&offset=
export function parseCommitteeRoute(p: PathParams, sp: SearchParams) {
  const chamber = committeeChamber(p1(p, 'chamber'));
  const code = p1(p, 'code');
  if (!validId(code) || !chamber) return null;
  return { chamber, code, tab: str(sp, 'tab'), offset: num(sp, 'offset'), key: `${chamber}-${code}` };
}

export function parseCommitteeReportRoute(p: PathParams) {
  const [c, n] = [p1(p, 'congress'), p1(p, 'number')];
  const type = p1(p, 'type').toLowerCase();
  if (!validId(c, n) || !/^(hrpt|srpt|erpt)$/.test(type)) return null;
  return { congress: Number(c), type: type as 'hrpt' | 'srpt' | 'erpt', number: Number(n), key: `${c}-${type}-${n}` };
}

export function parseCommitteePrintRoute(p: PathParams) {
  const [c, j] = [p1(p, 'congress'), p1(p, 'jacket')];
  const chamber = committeeChamber(p1(p, 'chamber'));
  if (!validId(c, j) || !chamber) return null;
  return { congress: Number(c), chamber, jacket: Number(j), key: `${c}-${chamber}-${j}` };
}

// The API serves a meeting of no one chamber at committee-meeting/{c}/nochamber/{id}.
export type MeetingChamber = CommitteeChamber | 'nochamber';

export function parseCommitteeMeetingRoute(p: PathParams) {
  const [c, id] = [p1(p, 'congress'), p1(p, 'id')];
  const raw = p1(p, 'chamber');
  const chamber: MeetingChamber | null = raw.toLowerCase() === 'nochamber' ? 'nochamber' : committeeChamber(raw);
  if (!validId(c, id) || !chamber) return null;
  return { congress: Number(c), chamber, id, key: `${c}-${chamber}-${id}` };
}

export function parseHearingRoute(p: PathParams) {
  const [c, j] = [p1(p, 'congress'), p1(p, 'jacket')];
  const chamber = committeeChamber(p1(p, 'chamber'));
  if (!validId(c, j) || !chamber) return null;
  return { congress: Number(c), chamber, jacket: Number(j), key: `${c}-${chamber}-${j}` };
}

export type CommunicationPrefix = 'house-communication' | 'senate-communication';
// /house-communication/{congress}/{ec|ml|pm|pt}/{n}, /senate-communication/{congress}/{ec|pm|pom}/{n}
export function parseCommunicationRoute(prefix: CommunicationPrefix, p: PathParams) {
  const [c, n] = [p1(p, 'congress'), p1(p, 'number')];
  const type = p1(p, 'type').toLowerCase();
  const types = prefix === 'house-communication' ? /^(ec|ml|pm|pt)$/ : /^(ec|pm|pom)$/;
  if (!validId(c, n) || !types.test(type)) return null;
  return { prefix, congress: Number(c), type, number: Number(n), key: `${c}-${type}-${n}` };
}

// /house-requirement/{number}?offset=
export function parseRequirementRoute(p: PathParams, sp: SearchParams) {
  const n = p1(p, 'number');
  if (!/^\d+$/.test(n)) return null;
  return { number: Number(n), offset: num(sp, 'offset'), key: n };
}

export function parseCrsReportRoute(p: PathParams) {
  const id = p1(p, 'id');
  if (!validId(id)) return null;
  return { id, key: id };
}

export function parseDailyRecordRoute(p: PathParams) {
  const [v, i] = [p1(p, 'volume'), p1(p, 'issue')];
  if (!/^\d+$/.test(v) || !/^\d+$/.test(i)) return null;
  return { volume: Number(v), issue: Number(i), key: `${v}-${i}` };
}

export function parseBoundRecordRoute(p: PathParams) {
  const [y, m, d] = [p1(p, 'year'), p1(p, 'month'), p1(p, 'day')];
  if (![y, m, d].every((x) => /^\d+$/.test(x))) return null;
  return { year: Number(y), month: Number(m), day: Number(d), key: `${y}-${m}-${d}` };
}
