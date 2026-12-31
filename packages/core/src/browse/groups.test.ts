import { describe, expect, test } from '@jest/globals';
import { COLLECTIONS, meetingRow } from './collections';
import { committeeColumns, meetingDays } from './groups';
import { listRows, type ListRow } from './rows';

const committee = (systemCode: string, name: string, chamber = 'House', committeeTypeCode = 'Standing', parent?: string) => ({
  systemCode,
  name,
  chamber,
  committeeTypeCode,
  ...(parent ? { parent: { systemCode: parent, name: `${parent} Committee` } } : {}),
});
const COMMITTEES = [
  committee('hszz', 'Ways and Means Committee'),
  committee('hsag', 'Agriculture Committee'),
  committee('hsag15', 'Forestry Subcommittee', 'House', 'Subcommittee', 'hsag'),
  committee('hsag03', 'Commodity Markets Subcommittee', 'House', 'Subcommittee', 'hsag'),
  committee('hlig', 'Permanent Select Committee on Intelligence', 'House', 'Select'),
  committee('hlcn', 'Climate Crisis Committee', 'House', 'Select'),
  committee('slin', 'Intelligence (Select) Committee', 'Senate', 'Select'),
  committee('ssju', 'Judiciary Committee', 'Senate'),
  committee('jsec', 'Joint Economic Committee', 'Joint', 'Joint'),
  committee('hsxx09', 'Lost Subcommittee', 'House', 'Subcommittee', 'gone'),
  committee('xxxx', 'Odd Committee', 'NoChamber', 'Other'),
];
const rowsOf = (items: unknown[], filter = '') => listRows(items, COLLECTIONS.committees!, new Map(), false, filter);
const titles = (rows: ListRow[]) => rows.map((r) => r.r.title);
const flat = (columns: ReturnType<typeof committeeColumns>) => columns.flatMap((c) => c.entries.flatMap((e) => [e.row.k, ...e.subcommittees.map((s) => s.k)]));
const column = (items: unknown[], chamber: string, filter = '') => committeeColumns(rowsOf(items, filter)).find((c) => c.chamber === chamber)!;

describe('committeeColumns', () => {
  test('every committee and subcommittee is there exactly once', () => {
    expect(flat(committeeColumns(rowsOf(COMMITTEES))).sort()).toEqual(COMMITTEES.map((c) => c.systemCode).sort());
  });

  test('also when a subcommittee comes before its parent, or one is on both of two pages', () => {
    const pages = [...COMMITTEES.slice(2, 8), ...COMMITTEES.slice(0, 3), ...COMMITTEES.slice(8), COMMITTEES[7]!];
    const keys = flat(committeeColumns(rowsOf(pages)));
    expect(keys.sort()).toEqual(COMMITTEES.map((c) => c.systemCode).sort());
    expect(column(pages, 'House').entries.find((e) => e.row.k === 'hsag')!.subcommittees.map((s) => s.k)).toEqual(['hsag03', 'hsag15']);
  });

  test('House, Senate, Joint, then any other chamber', () => {
    expect(committeeColumns(rowsOf(COMMITTEES)).map((c) => c.chamber)).toEqual(['House', 'Senate', 'Joint', 'NoChamber']);
    expect(committeeColumns(rowsOf([{ systemCode: 'a', name: 'A' }])).map((c) => c.chamber)).toEqual(['Other']);
  });

  test('standing committees A to Z, then the others; only a trailing " Committee" is dropped', () => {
    expect(titles(column(COMMITTEES, 'House').entries.map((e) => e.row))).toEqual([
      'Agriculture',
      'Ways and Means',
      'Climate Crisis',
      'Lost Subcommittee',
      'Permanent Select Committee on Intelligence',
    ]);
    expect(titles(column(COMMITTEES, 'Senate').entries.map((e) => e.row))).toEqual(['Judiciary', 'Intelligence (Select)']);
  });

  test('an orphan is listed on its own, saying whose it is', () => {
    const orphan = column(COMMITTEES, 'House').entries.find((e) => e.row.k === 'hsxx09')!;
    expect(orphan.subcommittees).toEqual([]);
    expect(orphan.row.r.line).toBe('Subcommittee of gone');
  });

  test('a filter leaves no empty column, and keeps a subcommittee whose parent it hides', () => {
    const columns = committeeColumns(rowsOf(COMMITTEES, 'forestry'));
    expect(columns.map((c) => c.chamber)).toEqual(['House']);
    expect(flat(columns)).toEqual(['hsag15']);
    expect(committeeColumns(rowsOf(COMMITTEES, 'nothing like it'))).toEqual([]);
  });
});

const meeting = (eventId: string) => ({ congress: 119, chamber: 'House', eventId });
const record = (date?: string) => ({ committeeMeeting: { title: 'T', date, committees: [{ name: 'House Ethics Committee' }] } });
const days = (dates: Record<string, ReturnType<typeof record> | null>, now = Date.parse('2026-12-31T12:00:00Z')) =>
  meetingDays(listRows(Object.keys(dates).map(meeting), COLLECTIONS.meetings!, new Map(Object.entries(dates)), false), now).map(
    (d) => [d.heading, d.rows.map((r) => [r.k, r.r.num])] as const,
  );
const am = (t: string) => `${t}\u00a0a.m.`;
const pm = (t: string) => `${t}\u00a0p.m.`;

describe('meetingDays', () => {
  test('a heading for each Eastern day, newest first, times in order', () => {
    expect(
      days({
        a: record('2026-12-23T15:00:00Z'),
        b: record('2026-12-17T16:00:00Z'),
        c: record('2026-12-23T14:00:00Z'),
        // 11:30 p.m. on the 17th in Washington, the 18th in UTC.
        d: record('2026-12-18T04:30:00Z'),
      }),
    ).toEqual([
      ['Wednesday, Dec 23', [['c', am('9:00')], ['a', am('10:00')]]],
      ['Thursday, Dec 17', [['b', am('11:00')], ['d', pm('11:30')]]],
    ]);
  });

  test('either side of the clock changes', () => {
    expect(
      days({
        // March 8, 2026: 1:59 a.m. EST, then 3:00 a.m. EDT.
        springBefore: record('2026-03-08T06:59:00Z'),
        springAfter: record('2026-03-08T07:00:00Z'),
        springEve: record('2026-03-08T04:59:00Z'),
        springNext: record('2026-03-09T04:00:00Z'),
        // November 1, 2026: the 1 a.m. hour comes twice.
        fallFirst: record('2026-11-01T05:30:00Z'),
        fallSecond: record('2026-11-01T06:30:00Z'),
        fallNext: record('2026-11-02T04:59:00Z'),
      }),
    ).toEqual([
      ['Sunday, Nov 1', [['fallFirst', am('1:30')], ['fallSecond', am('1:30')], ['fallNext', pm('11:59')]]],
      ['Monday, Mar 9', [['springNext', am('12:00')]]],
      ['Sunday, Mar 8', [['springBefore', am('1:59')], ['springAfter', am('3:00')]]],
      ['Saturday, Mar 7', [['springEve', pm('11:59')]]],
    ]);
  });

  test('a year that isn’t this one is named; then those with no date, and those not loaded', () => {
    expect(days({ lost: null, old: record('2025-01-08T15:00:00Z'), undated: record(), now: record('2026-01-08T15:00:00Z') }).map(([h]) => h)).toEqual([
      'Thursday, Jan 8',
      'Wednesday, Jan 8, 2025',
      'Date not set',
      'Date not loaded',
    ]);
    // Without times, they keep the list's order.
    expect(days({ b: record(), a: record() })[0]![1].map(([k]) => k)).toEqual(['b', 'a']);
  });
});

describe('meetingRow', () => {
  test('time, title, committee and type', () => {
    const r = meetingRow(meeting('7'), { committeeMeeting: { title: 'Markup', type: 'Markup', date: '2026-12-23T15:00:00Z', committees: [{ name: 'House Ethics Committee' }] } });
    expect(r).toMatchObject({
      href: '/committee-meeting/119/house/7',
      num: am('10:00'),
      title: 'Markup',
      line: 'House Ethics',
      status: 'Markup',
      day: '2026-12-23',
      at: Date.parse('2026-12-23T15:00:00Z'),
    });
  });

  test('canceled says so in place of the type', () => {
    expect(meetingRow(meeting('7'), { committeeMeeting: { type: 'Markup', meetingStatus: 'Canceled' } }).status).toBe('Canceled');
  });
});
