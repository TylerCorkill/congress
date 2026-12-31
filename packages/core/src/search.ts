// Search (/search?q=): congress.gov has no full-text search, so a query is
// read as the records it could name. Pure: parseQuery() returns every reading, and the
// search page loads, lists or opens them.
//
//   H.R. 3684 · hr3684 · 117 hr 3684 · S.J.Res. 5    bills and resolutions
//   S.Amdt. 2137 · 117 samdt 2137                    amendments
//   PN1272-5 · 118 PN 1272                           nominations (current Congress unless given)
//   Treaty Doc. 117-1                                treaties
//   Roll 369 · Senate vote 314 · 117 house roll 12   roll calls
//   https://www.congress.gov/bill/119th-congress/house-bill/3684, api.congress.gov URLs
//   Oregon · OR                                      members by state
//   Warren                                           members by name

import { AMDT_LABEL, STATES, TYPE_LABEL, congressFirstYear, ordinal, type BillType } from './format';
import { amendmentHref, apiHref, billHref, memberHref, hasHouseVotes, voteHref, withParams } from './routes';

export type AmendmentType = 'hamdt' | 'samdt' | 'suamdt';

export type Reading =
  | { kind: 'bill'; type: BillType; number: number; congress?: number }
  | { kind: 'amendment'; type: AmendmentType; number: number; congress?: number }
  | { kind: 'nomination'; number: string; congress: number; given: boolean }
  | { kind: 'treaty'; congress: number; number: number; suffix?: string }
  | { kind: 'vote'; chamber: 'House' | 'Senate'; roll: number; congress: number; session: number; given: boolean }
  | { kind: 'link'; href: string; text: string }
  | { kind: 'external'; href: string }
  | { kind: 'state'; code: string; name: string }
  | { kind: 'member'; name: string };

// The Congress and session the search reads unqualified numbers in.
export type SearchContext = { congress: number; current: number; year: number };

const BILL_WORDS: Record<string, BillType> = {
  hr: 'hr', hb: 'hr', s: 's', sb: 's', hjres: 'hjres', hjr: 'hjres', sjres: 'sjres', sjr: 'sjres',
  hconres: 'hconres', hcr: 'hconres', sconres: 'sconres', scr: 'sconres', hres: 'hres', sres: 'sres',
};
const AMDT_WORDS: Record<string, AmendmentType> = {
  hamdt: 'hamdt', ha: 'hamdt', samdt: 'samdt', sa: 'samdt', supamdt: 'suamdt', suamdt: 'suamdt', sup: 'suamdt',
};
// congress.gov URL slugs (www.congress.gov/bill/117th-congress/house-bill/3684).
const URL_BILL: Record<string, BillType> = {
  'house-bill': 'hr', 'senate-bill': 's', 'house-joint-resolution': 'hjres', 'senate-joint-resolution': 'sjres',
  'house-concurrent-resolution': 'hconres', 'senate-concurrent-resolution': 'sconres',
  'house-resolution': 'hres', 'senate-resolution': 'sres',
};
const URL_AMDT: Record<string, AmendmentType> = { 'house-amendment': 'hamdt', 'senate-amendment': 'samdt' };

const validCongress = (c: number, ctx: SearchContext) => Number.isInteger(c) && c >= 1 && c <= ctx.current;

// The session a roll call number is read in: the current one for the current Congress
// (its second starts with its second year), else both.
function sessions(congress: number, ctx: SearchContext): number[] {
  if (congress === ctx.current) return [ctx.year > congressFirstYear(congress) ? 2 : 1];
  return [1, 2];
}

// "117th" -> 117. Drops ordinal suffixes and the word "congress".
const ORD = /(\d+)\s*(?:st|nd|rd|th)\b/g;

function parseUrl(q: string, ctx: SearchContext): Reading[] | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(q) ? q : `https://${q}`);
  /* v8 ignore start -- parseQuery only calls this for strings that already match its host regex, which new URL() always accepts */
  } catch {
    return null;
  }
  /* v8 ignore stop */
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!/^(api\.)?congress\.gov$|^senate\.gov$|^clerk\.house\.gov$/.test(host)) return null;
  if (host === 'api.congress.gov') {
    const href = apiHref(u.href);
    return [href ? { kind: 'link', href, text: u.pathname.replace(/^\/v3\//, '') } : { kind: 'external', href: u.href }];
  }
  const segs = u.pathname.split('/').filter(Boolean).map((s) => s.toLowerCase());
  const c = Number((segs[1] || '').replace(/(st|nd|rd|th)-congress$/, ''));
  if (host === 'congress.gov' && validCongress(c, ctx)) {
    const n = Number(segs[3]);
    if (segs[0] === 'bill' && URL_BILL[segs[2]] && n > 0) return [{ kind: 'bill', type: URL_BILL[segs[2]], number: n, congress: c }];
    if (segs[0] === 'amendment' && URL_AMDT[segs[2]] && n > 0) return [{ kind: 'amendment', type: URL_AMDT[segs[2]], number: n, congress: c }];
    if (segs[0] === 'nomination' && /^\d+(-\d+)?$/.test(segs[2] || '')) return [{ kind: 'nomination', congress: c, number: segs[2], given: true }];
    if (segs[0] === 'treaty-document' && /^\d+$/.test(segs[2] || '')) return [{ kind: 'treaty', congress: c, number: Number(segs[2]) }];
  }
  // www.congress.gov/member/elizabeth-warren/W000817
  if (host === 'congress.gov' && segs[0] === 'member') {
    const id = u.pathname.split('/').filter(Boolean).find((s) => /^[A-Z]\d{6}$/.test(s));
    if (id) return [{ kind: 'link', href: memberHref(id), text: `Member ${id}` }];
  }
  // www.senate.gov/legislative/LIS/roll_call_votes/vote1171/vote_117_1_00314.htm
  const sv = u.pathname.match(/vote_(\d+)_(\d)_(\d+)\.(htm|xml)/i);
  if (host === 'senate.gov' && sv && validCongress(Number(sv[1]), ctx))
    return [{ kind: 'vote', chamber: 'Senate', congress: Number(sv[1]), session: Number(sv[2]), roll: Number(sv[3]), given: true }];
  // clerk.house.gov/Votes/2021369: the year, then the roll number.
  const hv = u.pathname.match(/\/votes\/(\d{4})(\d+)$/i);
  if (host === 'clerk.house.gov' && hv) {
    const year = Number(hv[1]);
    const congress = Math.floor((year - 1789) / 2) + 1;
    if (validCongress(congress, ctx)) return [{ kind: 'vote', chamber: 'House', congress, session: year % 2 ? 1 : 2, roll: Number(hv[2]), given: true }];
  }
  return [{ kind: 'external', href: u.href }];
}

export function parseQuery(raw: string, ctx: SearchContext): Reading[] {
  const q = raw.trim().replace(/\s+/g, ' ');
  if (!q) return [];
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*(congress\.gov|senate\.gov|house\.gov)\//i.test(q)) return parseUrl(q, ctx) ?? [];

  const s = q.toLowerCase().replace(ORD, '$1').replace(/\bcongress\b/g, ' ').replace(/\s+/g, ' ').trim();

  // Treaty Doc. 117-1, treaty 117-1A
  const tr = s.match(/^(?:treaty|td)\.?\s*(?:doc(?:ument)?\.?)?\s*(?:no\.?)?\s*(\d{1,3})\s*-\s*(\d+)([a-z])?$/);
  if (tr && validCongress(Number(tr[1]), ctx)) return [{ kind: 'treaty', congress: Number(tr[1]), number: Number(tr[2]), suffix: tr[3]?.toUpperCase() }];

  // PN1272-5, 118 PN 1272, PN 1272 (118)
  const pn = s.match(/^(?:(\d{1,3})\s+)?pn\s*(\d+(?:-\d+)?)(?:\s*\(?(\d{1,3})\)?)?$/);
  if (pn) {
    const c = Number(pn[1] || pn[3] || ctx.congress);
    if (validCongress(c, ctx)) return [{ kind: 'nomination', congress: c, number: pn[2], given: !!(pn[1] || pn[3]) }];
  }

  // Roll 369, roll call 12, House vote 5, Senate vote 314, record vote 88, 117 senate vote 314 session 1
  const rv = s.match(/^(?:(\d{1,3})\s+)?(?:(house|senate)\s+)?(roll(?:\s*call)?|(?:record\s+)?vote)\s*(?:no\.?|number|#)?\s*:?\s*(\d{1,4})(?:\s*(?:session|sess\.?)\s*(\d))?(?:\s*\(?(\d{1,3})\)?)?$/);
  if (rv) {
    const given = !!(rv[1] || rv[6]);
    const congress = Number(rv[1] || rv[6] || ctx.congress);
    if (validCongress(congress, ctx)) {
      // "Roll no." is the House's term and "Record vote" the Senate's; plain "vote" is either.
      const chambers: ('House' | 'Senate')[] = rv[2] ? [rv[2] === 'house' ? 'House' : 'Senate'] : rv[3].startsWith('roll') ? ['House', 'Senate'] : rv[3].startsWith('record') ? ['Senate'] : ['House', 'Senate'];
      const ss = rv[5] ? [Number(rv[5])] : sessions(congress, ctx);
      return chambers.flatMap((chamber) => ss.map((session) => ({ kind: 'vote' as const, chamber, congress, session, roll: Number(rv[4]), given: given && ss.length === 1 })));
    }
  }

  // Bills and amendments: [congress] type number [congress], with dots and spaces anywhere
  // in the type ("H. J. Res. 5", "hjres5").
  const toks = (s.replace(/\./g, ' ').match(/[a-z]+|\d+/g) || []).reduce<string[]>((out, t) => {
    if (/^[a-z]/.test(t) && out.length && /^[a-z]/.test(out[out.length - 1])) out[out.length - 1] += t;
    else out.push(t);
    return out;
  }, []);
  const leg = matchLeg(toks);
  if (leg) {
    const { word, number, congress } = leg;
    if (congress != null && !validCongress(congress, ctx)) return [];
    if (BILL_WORDS[word]) return [{ kind: 'bill', type: BILL_WORDS[word], number, congress }];
    if (AMDT_WORDS[word]) return [{ kind: 'amendment', type: AMDT_WORDS[word], number, congress }];
  }

  // A state by code or name.
  const up = q.toUpperCase();
  if (/^[A-Z]{2}$/.test(up) && STATES[up]) return [{ kind: 'state', code: up, name: STATES[up] }];
  const byName = Object.entries(STATES).find(([, n]) => n.toLowerCase() === s);
  if (byName) return [{ kind: 'state', code: byName[0], name: byName[1] }];

  // Anything else made of name characters: a member name.
  if (/^[a-z][a-z .,'-]{1,60}$/i.test(q) && q.replace(/[^a-z]/gi, '').length >= 3) return [{ kind: 'member', name: q }];
  return [];
}

function matchLeg(toks: string[]): { word: string; number: number; congress?: number } | null {
  const isNum = (t?: string) => !!t && /^\d+$/.test(t);
  const isWord = (t?: string) => !!t && (t in BILL_WORDS || t in AMDT_WORDS);
  if (toks.length === 2 && isWord(toks[0]) && isNum(toks[1])) return { word: toks[0], number: Number(toks[1]) };
  if (toks.length === 3 && isNum(toks[0]) && isWord(toks[1]) && isNum(toks[2])) return { word: toks[1], number: Number(toks[2]), congress: Number(toks[0]) };
  if (toks.length === 3 && isWord(toks[0]) && isNum(toks[1]) && isNum(toks[2])) return { word: toks[0], number: Number(toks[1]), congress: Number(toks[2]) };
  return null;
}

// ---------- describing and linking ----------

const TYPE_SINGULAR: Record<string, string> = {
  hr: 'House bill', s: 'Senate bill', hjres: 'House joint resolution', sjres: 'Senate joint resolution',
  hconres: 'House concurrent resolution', sconres: 'Senate concurrent resolution', hres: 'House resolution', sres: 'Senate resolution',
};
const AMDT_NAME: Record<AmendmentType, string> = { hamdt: 'House amendment', samdt: 'Senate amendment', suamdt: 'Senate unprinted amendment' };

// "House bill 3684", "Senate roll call 314 (117th Congress, 1st session)".
export function describe(r: Reading): string {
  switch (r.kind) {
    case 'bill':
      return `${TYPE_SINGULAR[r.type]} ${r.number}${r.congress ? ` in the ${ordinal(r.congress)} Congress` : ''}`;
    case 'amendment':
      return `${AMDT_NAME[r.type]} ${r.number}${r.congress ? ` in the ${ordinal(r.congress)} Congress` : ''}`;
    case 'nomination':
      return `nomination PN${r.number} in the ${ordinal(r.congress)} Congress`;
    case 'treaty':
      return `Treaty Document ${r.congress}-${r.number}${r.suffix ?? ''}`;
    case 'vote':
      return `${r.chamber} roll call ${r.roll} (${ordinal(r.congress)} Congress, ${ordinal(r.session)} session)`;
    case 'link':
      return `a link to ${r.text}`;
    case 'external':
      return 'a link this app has no page for';
    case 'state':
      return `members from ${r.name}`;
    case 'member':
      return `a member's name`;
  }
}

// The record's short citation: "H.R. 3684", "S.Amdt. 2137", "PN1272-5".
export function citation(r: Reading): string {
  switch (r.kind) {
    case 'bill':
      return `${TYPE_LABEL[r.type]} ${r.number}`;
    case 'amendment':
      return `${AMDT_LABEL[r.type]} ${r.number}`;
    case 'nomination':
      return `PN${r.number}`;
    case 'treaty':
      return `Treaty Doc. ${r.congress}-${r.number}${r.suffix ?? ''}`;
    case 'vote':
      return `${r.chamber} roll call ${r.roll}`;
    default:
      return describe(r);
  }
}

// In-app link for a reading in a given Congress (bills and amendments with none use `congress`).
export function hrefOf(r: Reading, congress?: number): string | null {
  switch (r.kind) {
    case 'bill':
      return billHref(r.congress ?? congress, r.type, r.number);
    case 'amendment':
      return amendmentHref(r.congress ?? congress, r.type, r.number);
    case 'nomination':
      return `/nomination/${r.congress}/${r.number}`;
    case 'treaty':
      return `/treaty/${r.congress}/${r.number}${r.suffix ? `/${r.suffix}` : ''}`;
    case 'vote':
      return voteHref(r.chamber, r.congress, r.session, r.roll);
    case 'link':
      return r.href;
    case 'state':
      return withParams('/members', { state: r.code });
    default:
      return null;
  }
}

// Where to go without showing results: exactly one reading that names one record,
// Congress included (a URL, "117 hr 3684", a treaty).
export function directHref(readings: Reading[]): string | null {
  if (readings.length !== 1) return null;
  const r = readings[0];
  if ((r.kind === 'bill' || r.kind === 'amendment') && r.congress) return hrefOf(r);
  // A House vote before the 115th is the Clerk's page: it's listed, not opened for the reader.
  if ((r.kind === 'nomination' || r.kind === 'vote') && r.given) return r.kind === 'vote' && r.chamber === 'House' && !hasHouseVotes(r.congress) ? null : hrefOf(r);
  if (r.kind === 'treaty' || r.kind === 'link') return hrefOf(r);
  return null;
}

// Search congress.gov itself for anything this can't read.
export const congressGovSearch = (q: string) => `https://www.congress.gov/search?q=${encodeURIComponent(JSON.stringify({ search: q }))}`;
