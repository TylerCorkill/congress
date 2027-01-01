// The sentences of the five committee record pages (committee, report, print, meeting,
// hearing), built from the record's own fields by fixed patterns. A part whose field is
// missing is left out; with nothing to say there is no sentence (''). en-US whatever the
// reader's locale; times are Eastern. Shared by the web and native apps.

import { safeUrl } from '../format';
import { sentenceDate } from '../voteSentences';

const NB = '\u00a0';
const EASTERN = 'America/New_York';

/** "Joint" for a record of no one chamber, however the data puts it; '' with no field. */
export const chamberName = (c?: string | null) => {
  const s = String(c || '').toLowerCase();
  return s === 'house' ? 'House' : s === 'senate' ? 'Senate' : s ? 'Joint' : '';
};

const dayOf = (date?: string | null) => {
  const d = String(date || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
};
const noonUTC = (d: string) => new Date(`${d}T12:00:00Z`);
const usDay = (d: string, o: Intl.DateTimeFormatOptions) => noonUTC(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
/** A fact's date, always with its year: "December 9, 2026"; '' with no date. */
export const fullDate = (date?: string | null) => (dayOf(date) ? usDay(dayOf(date), { year: 'numeric', month: 'long', day: 'numeric' }) : '');

/** "The" before a name that doesn't bring its own; `the` is "The " or "the ". */
const withThe = (name: string, the = 'The ') => (/^the\s/i.test(name) ? name : the + name);
/** "The A", "The A and the B", "The A, the B and the C". */
function theNames(names: string[]) {
  const all = names.map((n, i) => withThe(n, i ? 'the ' : 'The '));
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0]!;
}

// "a.m." and "St." already end their sentence.
const stop = (s: string) => (!s || s.endsWith('.') ? s : `${s}.`);

// ---------- committee ----------

export type CommitteeFacts = {
  /** "Standing", "Select", ...; congress.gov's type. */
  type?: string;
  subcommittee?: boolean;
  parent?: string;
  former?: boolean;
  /** The oldest history entry's start. */
  start?: string;
  /** The newest history entry's end. */
  end?: string;
};

const KINDS = ['standing', 'select', 'special', 'joint'];

export const committeeSentence = (facts: CommitteeFacts, now: Date): string => stop(committeeWords(facts, now));

function committeeWords({ type, subcommittee, parent, former, start, end }: CommitteeFacts, now: Date): string {
  const date = (d?: string) => sentenceDate(dayOf(d), now);
  const from = date(start);
  const to = date(end);
  const lower = String(type || '').replace(/\s*committee$/i, '').toLowerCase();
  const kind = KINDS.includes(lower) ? `${lower} ` : '';
  const of = parent ? ` of ${withThe(parent, 'the ')}` : '';
  if (former) {
    const what = subcommittee ? `A former subcommittee${of}` : `A former ${kind}committee`;
    if (from && to) return `${what}, from ${from} to ${to}`;
    if (from) return `${what}, established ${from}`;
    return to ? `${what}, until ${to}` : what;
  }
  if (subcommittee) return `A subcommittee${of}${from ? ` since ${from}` : ''}`;
  if (kind) return `A ${kind}committee${from ? ` since ${from}` : ''}`;
  return from ? `Established ${from}` : '';
}

// ---------- report & print ----------

const COUNTS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export type ReportFacts = { committees: string[]; issued?: string; parts: number; conference?: boolean };

export function reportSentence({ committees, issued, parts, conference }: ReportFacts, now: Date): string {
  const on = sentenceDate(dayOf(issued), now);
  let first = '';
  if (parts > 1) first = `Filed in ${COUNTS[parts - 2] ?? parts} parts.`;
  else if (committees.length) first = on ? `${theNames(committees)} filed it on ${on}.` : `Filed by ${theNames(committees).replace(/^The /, 'the ')}.`;
  else if (on) first = `Filed on ${on}.`;
  return [first, conference ? 'A conference report.' : ''].filter(Boolean).join(' ');
}

export function printSentence({ chamber, congress }: { chamber?: string; congress?: string }): string {
  const name = chamberName(chamber);
  const where = name === 'House' || name === 'Senate' ? ` for the ${name}` : '';
  const when = congress ? ` in the ${congress} Congress` : '';
  return where || when ? `Printed${where}${when}.` : '';
}

// ---------- meeting ----------

export type Location = { room?: string; building?: string; address?: unknown };
type Address = { building_name?: string; 'street-address'?: string; city?: string; state?: string; postal_code?: string };

const dashes = (s?: string) => (/^[-–—\s]*$/.test(s || '') ? '' : s!.trim());
// "Capitol Visitor Center (Senate side" has lost its closing bracket.
const unbracketed = (s?: string) => dashes(String(s || '').replace(/\s*\([^)]*\)?/g, ''));

// A field meeting's address arrives as JSON in a string. Never shown raw.
function readAddress(address: unknown): { fields?: Address; line?: string } {
  if (!address) return {};
  if (typeof address === 'object') return { fields: address as Address };
  const s = String(address).trim();
  if (!/^[{[]/.test(s)) return { line: s };
  try {
    return { fields: JSON.parse(s) as Address };
  } catch {
    return {};
  }
}

/** The whole address in one line, for a "Where" fact. */
export function addressLine(address: unknown): string {
  const { fields: a, line } = readAddress(address);
  if (!a) return line || '';
  return [a.building_name, a['street-address'], a.city, [a.state, a.postal_code].filter(Boolean).join(' ')].map((x) => dashes(x)).filter(Boolean).join(', ');
}

/** The sentence's place (the building, or a field meeting's town) and the frame's row. */
export function meetingPlace(location?: Location): { where: string; label: 'Room' | 'Place'; value: string } {
  const { fields: a, line } = readAddress(location?.address);
  const city = dashes(a?.city);
  if (a && city) {
    const town = [city, dashes(a.state)].filter(Boolean).join(', ');
    const street = [dashes(a.building_name), dashes(a['street-address'])].filter(Boolean).join(', ');
    return { where: `in ${town}`, label: 'Place', value: street || town };
  }
  const building = unbracketed(location?.building);
  const value = [building, unbracketed(location?.room)].filter(Boolean).join(', ');
  const where = building ? `in ${withThe(building, 'the ')}` : '';
  return value ? { where, label: 'Room', value } : { where, label: 'Place', value: addressLine(a ?? line) };
}

const easternDay = (t: Date) => t.toLocaleDateString('en-CA', { timeZone: EASTERN });

/** A meeting's day and time in Eastern time: { day: "2026-12-16", time: "10:00 a.m." }; either may be ''. */
export function meetingWhen(date?: string): { day: string; time: string; at: number } {
  const t = new Date(date || '');
  if (!date || isNaN(t.getTime())) return { day: '', time: '', at: NaN };
  // A date with no time is that calendar day.
  if (dayOf(date) === date) return { day: date, time: '', at: noonUTC(date).getTime() };
  const time = t.toLocaleTimeString('en-US', { timeZone: EASTERN, hour: 'numeric', minute: '2-digit' }).replace(/\s*([AP])M/, (_, h: string) => `${NB}${h.toLowerCase()}.m.`);
  return { day: easternDay(t), time, at: t.getTime() };
}

export function meetingSentence({ date, status, location }: { date?: string; status?: string; location?: Location }, now: Date): string {
  const { day, time } = meetingWhen(date);
  const when = day ? `${sentenceDate(day, now)}${time ? ` at ${time}` : ''}` : '';
  const off = /cancel/i.test(status || '') ? 'Canceled.' : /postpone/i.test(status || '') ? 'Postponed.' : '';
  if (off) return when ? `${off} ${stop(`It was set for ${when}`)}` : off;
  const { where } = meetingPlace(location);
  const main = when && where ? `${when}, ${where}` : when || (where && where.charAt(0).toUpperCase() + where.slice(1));
  if (!/resched/i.test(status || '')) return stop(main);
  return main ? `${stop(main)} Rescheduled.` : 'Rescheduled.';
}

// ---------- hearing ----------

/** "January 22, 2026", "January 22 and 23, 2026", "January 22 to 25, 2026"; the year left out when `now`'s. */
export function hearingDates(dates: (string | undefined)[], now?: Date): { text: string; range: boolean } {
  const days = [...new Set(dates.map((d) => dayOf(d)).filter(Boolean))].sort();
  if (!days.length) return { text: '', range: false };
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const thisYear = now ? easternDay(now).slice(0, 4) : '';
  const year = (d: string) => (d.startsWith(thisYear) && thisYear ? '' : `, ${d.slice(0, 4)}`);
  const md = (d: string) => usDay(d, { month: 'long', day: 'numeric' }).replace(' ', NB);
  if (days.length === 1) return { text: md(first) + year(first), range: false };
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const end = sameYear && first.slice(0, 7) === last.slice(0, 7) ? String(Number(last.slice(8))) : md(last);
  const start = md(first) + (sameYear ? '' : `, ${first.slice(0, 4)}`);
  const tail = sameYear ? year(last) : `, ${last.slice(0, 4)}`;
  return { text: `${start} ${days.length === 2 ? 'and' : 'to'} ${end}${tail}`, range: days.length > 2 };
}

export function hearingSentence({ committees, dates }: { committees: string[]; dates: (string | undefined)[] }, now: Date): string {
  const { text, range } = hearingDates(dates, now);
  const on = text && `${range ? 'from' : 'on'} ${text}`;
  if (committees.length) return on ? `${theNames(committees)} held it ${on}.` : `Held by ${theNames(committees).replace(/^The /, 'the ')}.`;
  return on ? `Held ${on}.` : '';
}

// ---------- "Read it" ----------

/** One link of a record's "Read it" list. */
export type ReadLink = { label: string; url: string };

/** "Read the text", "Open the PDF", the other formats by the source's type name, errata last. */
export function readLinks(formats: { url?: string; type?: string; isErrata?: string }[]): ReadLink[] {
  const used = new Set<string>();
  const ranked = formats.flatMap((f) => {
    const url = safeUrl(f.url);
    if (!url) return [];
    if (f.isErrata === 'Y') return [{ rank: 3, label: `${f.type || 'Text'} (errata)`, url }];
    const main = f.type === 'Formatted Text' ? 'Read the text' : f.type === 'PDF' ? 'Open the PDF' : '';
    if (main && !used.has(main)) {
      used.add(main);
      return [{ rank: main === 'Read the text' ? 0 : 1, label: main, url }];
    }
    return [{ rank: 2, label: f.type || 'Text', url }];
  });
  return ranked.sort((a, b) => a.rank - b.rank).map(({ label, url }) => ({ label, url }));
}
