// Constants and pure formatting helpers shared by every view.

export const TYPE_LABEL: Record<string, string> = {
  hr: 'H.R.', s: 'S.', hjres: 'H.J.Res.', sjres: 'S.J.Res.',
  hconres: 'H.Con.Res.', sconres: 'S.Con.Res.', hres: 'H.Res.', sres: 'S.Res.',
};
export const BILL_TYPES = ['hr', 's', 'hjres', 'sjres', 'hconres', 'sconres', 'hres', 'sres'] as const;
export type BillType = (typeof BILL_TYPES)[number];
export const isBillType = (t: string): t is BillType => (BILL_TYPES as readonly string[]).includes(t);

// The Bills list's Chamber filter narrows its Type list. A type of another chamber maps
// to the same kind of measure (hconres → sconres, hr → s); All types and Became law
// become the chamber's bills, since congress.gov can't list "every House type" as one
// pageable list.
export type BillChamber = 'house' | 'senate';
export const isBillChamber = (c: string): c is BillChamber => c === 'house' || c === 'senate';
export function typeInChamber(type: string, chamber: BillChamber): BillType {
  const prefix = chamber === 'house' ? 'h' : 's';
  if (!isBillType(type)) return chamber === 'house' ? 'hr' : 's';
  if (type.startsWith(prefix)) return type;
  const kind = type === 'hr' || type === 's' ? '' : type.slice(1);
  return (kind ? prefix + kind : chamber === 'house' ? 'hr' : 's') as BillType;
}

export const TYPE_NAME: Record<string, string> = {
  hr: 'House bills', s: 'Senate bills', hjres: 'House joint resolutions', sjres: 'Senate joint resolutions',
  hconres: 'House concurrent resolutions', sconres: 'Senate concurrent resolutions',
  hres: 'House simple resolutions', sres: 'Senate simple resolutions',
};

export const AMDT_LABEL: Record<string, string> = { hamdt: 'H.Amdt.', samdt: 'S.Amdt.', suamdt: 'S.Up.Amdt.' };

export const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AS: 'American Samoa', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', GU: 'Guam', HI: 'Hawaii',
  ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', MP: 'Northern Mariana Islands', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VI: 'U.S. Virgin Islands',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
/** A state's or territory's code from congress.gov's name ('' if unknown). It writes the Virgin Islands both ways. */
export const stateCode = (name?: string) => (name === 'Virgin Islands' ? 'VI' : Object.keys(STATES).find((k) => STATES[k] === name) || '');

export const PAGE_SIZE = 50;
export const congressFirstYear = (c: number) => 1789 + 2 * (c - 1);
/** The Congress sitting now. A new one starts at noon Eastern (17:00 UTC) on January 3 of an odd year, so until
 *  then it's still the last one. Read on each call: a server or an open app can outlive a Congress. */
export const currentCongress = (now = Date.now()) => {
  const c = Math.floor((new Date(now).getUTCFullYear() - 1789) / 2) + 1;
  return now < Date.UTC(congressFirstYear(c), 0, 3, 17) ? c - 1 : c;
};
/** Every Congress from the current one back to `first`, for the pickers. */
export const congressesSince = (first: number) => {
  const current = currentCongress();
  return Array.from({ length: current - first + 1 }, (_, i) => current - i);
};

export const lc = (s: unknown) => String(s ?? '').toLowerCase();
export const label = (type: unknown, number: unknown) =>
  `${TYPE_LABEL[lc(type)] || String(type ?? '').toUpperCase()} ${number ?? ''}`;
export const amdtLabel = (type: unknown, number: unknown) =>
  `${AMDT_LABEL[lc(type)] || String(type ?? '').toUpperCase()} ${number ?? ''}`;
export const legLabel = (type: unknown, number: unknown) => (AMDT_LABEL[lc(type)] ? amdtLabel(type, number) : label(type, number));

/** A part of an address read back; as it is when it can't be decoded (a lone "%", or Latin-1 escapes). */
export const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][((n % 100) >> 3) ^ 1 && n % 10] || 'th');
export type PartyKey = 'D' | 'R' | 'I';
export const partyKey = (p: unknown): PartyKey => {
  const s = String(p || '').charAt(0).toUpperCase();
  return s === 'D' || s === 'R' ? s : 'I';
};
export const PARTY_NAME: Record<PartyKey, string> = { D: 'Democrats', R: 'Republicans', I: 'Independents' };
export const PARTY_ONE: Record<PartyKey, string> = { D: 'Democrat', R: 'Republican', I: 'Independent' };
// "Last, First M." -> "First M. Last"
export const displayName = (n?: string) =>
  n?.includes(',') ? n.split(',').slice(1).join(',').trim() + ' ' + n.split(',')[0] : n || '';
export const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
export const join = (...parts: unknown[]) => parts.filter(Boolean).join(' · ');

export function fmtDate(d?: string | null): string {
  if (!d) return '';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00' : d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
// A list row's date, "Dec 11": the year shows only when it isn't the current one (in Washington).
export function listDate(d: string | null | undefined, now: number): string {
  const date = String(d ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const year = new Date(now).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' });
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(date.startsWith(year) ? {} : { year: 'numeric' }) });
}
// Date-only fields come as midnight-Eastern timestamps; format the calendar day so
// western time zones don't show the day before.
export const day = (d?: string | null) => (d ? fmtDate(String(d).slice(0, 10)) : '');
export const longDay = (d?: string | null) =>
  d
    ? new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(undefined, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
      })
    : '';
export const dateTime = (d?: string | null) => {
  const t = new Date(d || '');
  return d && !isNaN(t.getTime())
    ? t.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'
    : '';
};
export const clip = (s: unknown, n = 240) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
};
export const stripTags = (html: unknown) => String(html ?? '').replace(/<[^>]*>/g, ' ');
export const safeUrl = (u: unknown): string | null => (/^https?:\/\//i.test(String(u || '')) ? String(u) : null);
export function uniqBy<T>(list: T[], key: (x: T) => unknown): T[] {
  const seen = new Set<unknown>();
  return list.filter((x) => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- titles in capitals ----------

// Lowercase inside a title, capital when first or last.
const SMALL_WORDS = new Set('a an and as at but by for from in into nor of on or per the to via vs with'.split(' '));
// Kept in capitals. Only ones that aren't also ordinary words (so no IT, AID or ICE).
const ACRONYMS = new Set(
  'AI ATF CBO CBP CCP CDC CIA CISA COVID DEA DHS DOD DOJ EPA EU FAA FBI FCC FDA FDIC FEMA FERC FTC GAO HHS HUD IRS NASA NATO NDAA NIH NIST NOAA NSA NSF OMB SBA SNAP TSA UN US USA USDA USPS VA WTO II III IV VI VII VIII IX XI XII XIII'.split(' '),
);

function titleWord(word: string, edge: boolean): string {
  // Always matches: each of the three may be empty.
  const [, lead, body, tail] = /^([^A-Z0-9]*)(.*?)([^A-Z0-9]*)$/.exec(word) as unknown as [string, string, string, string];
  const rest = tail.startsWith('.') ? body + '.' : body;
  const after = tail.startsWith('.') ? tail.slice(1) : tail;
  // H.R., U.S., S., H.J.RES., with or without a bill's number after it.
  if (/^(?:[A-Z]\.)+(?:(?:CON\.)?RES\.)?\d*$/.test(rest)) return lead + rest.replace('CON.', 'Con.').replace('RES.', 'Res.') + after;
  if (/^\d/.test(body)) return lead + (/^\d+(?:ST|ND|RD|TH|S)$/.test(body) ? body.toLowerCase() : body) + tail;
  // "SEC. 5" is a section, not the Securities and Exchange Commission.
  const [stem = '', ...suffix] = body.split(/(?=['’])/);
  if (ACRONYMS.has(stem)) return lead + stem + suffix.join('').toLowerCase() + tail;
  const lower = body.toLowerCase();
  if (!edge && SMALL_WORDS.has(lower)) return lead + lower + tail;
  // O'Brien, D'Amato.
  return lead + lower.replace(/^(?:([od])(['’]))?(.)/, (_, p: string | undefined, q: string | undefined, c: string) => (p ? p.toUpperCase() + q : '') + c.toUpperCase()) + tail;
}

/** A title written all in capitals, in title case; any other title as it is. No words change. */
export function titleCase(title: string): string {
  if (/\p{Ll}/u.test(title)) return title;
  // Words sit at the even places, what separates them (spaces, hyphens, dashes) at the odd ones.
  const parts = title.split(/(\s+|[-—–])/);
  const words = parts.map((p, i) => (i % 2 ? '' : p)).filter(Boolean);
  let n = 0;
  return parts
    .map((part, i) => {
      if (i % 2 || !part) return part;
      const before = parts.slice(0, i).join('').trimEnd();
      const edge = n === 0 || n === words.length - 1 || /[:—]$/.test(before);
      n++;
      return titleWord(part, edge);
    })
    .join('');
}

// ---------- chart time helpers ----------

export const DAY_MS = 864e5;
// "YYYY-MM-DD..." -> UTC midnight timestamp.
export const toT = (d: unknown) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
const fmtUTC = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
export const fmtDay = (t: number) => fmtUTC(t, { year: 'numeric', month: 'short', day: 'numeric' });
export const fmtMonthDay = (t: number) => fmtUTC(t, { month: 'short', day: 'numeric' });
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
export const congressStart = (c: number) => Date.UTC(congressFirstYear(c), 0, 3);
export const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};
export const daysBetween = (a: unknown, b: unknown) => Math.round((toT(b) - toT(a)) / DAY_MS);

/** A person's name, without a trailing "[D-OR-3]". '' when the record has no name at all. */
export const personName = (p: { fullName?: string; firstName?: string; lastName?: string }) =>
  String(p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' ')).replace(/\s*\[.*\]$/, '');
