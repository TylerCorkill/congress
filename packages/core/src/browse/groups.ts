import type { ListRow } from './rows';

// How the collection pages that aren't a plain list group their rows, as plain data: the
// apps only draw it. Each takes the rows the page shows (already filtered), so a heading
// with nothing under it isn't there, and every row is in exactly one place.

export type CommitteeEntry = { row: ListRow; subcommittees: ListRow[] };
export type CommitteeColumn = { chamber: string; entries: CommitteeEntry[] };

const CHAMBERS = ['House', 'Senate', 'Joint'];
const place = (chamber: string) => (CHAMBERS.indexOf(chamber) + 1 || CHAMBERS.length + 1);
const byName = (a: ListRow, b: ListRow) => String(a.r.title).localeCompare(String(b.r.title), 'en-US');

/**
 * Committees in columns by chamber: House, Senate, Joint. In each, standing committees A to Z,
 * then the others A to Z, with subcommittees under their parent. A subcommittee whose parent
 * isn't among the rows is listed on its own.
 */
export function committeeColumns(rows: ListRow[]): CommitteeColumn[] {
  // A committee listed twice (a list that moved between two requests) is taken once.
  const all = [...new Map(rows.map((row) => [row.k, row])).values()];
  const tops = new Map<string, CommitteeEntry>();
  for (const row of all) if (!row.r.parent) tops.set(row.k, { row, subcommittees: [] });
  const entries = [...tops.values()];
  for (const row of all) {
    if (!row.r.parent) continue;
    const parent = tops.get(row.r.parent);
    if (parent) parent.subcommittees.push(row);
    else entries.push({ row, subcommittees: [] });
  }
  for (const e of entries) e.subcommittees.sort(byName);
  entries.sort((a, b) => Number(!a.row.r.standing) - Number(!b.row.r.standing) || byName(a.row, b.row));
  const chambers = [...new Set(entries.map((e) => String(e.row.r.chamber || 'Other')))].sort((a, b) => place(a) - place(b));
  return chambers.map((chamber) => ({ chamber, entries: entries.filter((e) => String(e.row.r.chamber || 'Other') === chamber) }));
}

export type MeetingDay = { key: string; heading: string; rows: ListRow[] };

const NO_DATE = 'none';
// The meeting's record didn't load, so whether it has a date isn't known.
const NOT_LOADED = 'unloaded';

// "Wednesday, Dec 23", with the year when it isn't this one's. `day` is an Eastern calendar day.
const dayHeading = (day: string, thisYear: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    ...(day.startsWith(thisYear) ? {} : { year: 'numeric' }),
  });

/**
 * Meetings under a heading for each Eastern day, days newest first and times in order. Then
 * those with no date, then those whose record didn't load.
 */
export function meetingDays(rows: ListRow[], now: number): MeetingDay[] {
  const thisYear = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).slice(0, 4);
  const days = new Map<string, ListRow[]>();
  for (const row of rows) {
    const key = row.r.day || (row.r.unloaded ? NOT_LOADED : NO_DATE);
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(row);
  }
  const rank = (key: string) => (key === NOT_LOADED ? 2 : key === NO_DATE ? 1 : 0);
  return [...days]
    .sort(([a], [b]) => rank(a) - rank(b) || b.localeCompare(a))
    .map(([key, list]) => ({
      key,
      heading: key === NO_DATE ? 'Date not set' : key === NOT_LOADED ? 'Date not loaded' : dayHeading(key, thisYear),
      rows: [...list].sort((a, b) => (a.r.at || 0) - (b.r.at || 0)),
    }));
}
