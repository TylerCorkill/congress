import { expect, test } from '@jest/globals';
import { parseQuery } from '../search';
import {
  billSectionTitle,
  congressGovLabel,
  demoBillRow,
  exampleText,
  listedNote,
  membersTitle,
  memberSummary,
  noMatch,
  noMemberMatch,
  SEARCH_EXAMPLES,
  SEARCH_RECENT,
  recentCongresses,
  searchSections,
} from './search';

test('recentCongresses lists the latest few, never below the first', () => {
  expect(SEARCH_RECENT).toBe(4);
  expect(recentCongresses(119)).toEqual([119, 118, 117, 116]);
  expect(recentCongresses(2)).toEqual([2, 1]);
  expect(recentCongresses(1)).toEqual([1]);
  expect(recentCongresses(0)).toEqual([]);
});

test('every search example has text', () => {
  for (const e of SEARCH_EXAMPLES) {
    expect(e.ex.length).toBeGreaterThan(0);
    expect(e.what).toBeTruthy();
  }
});

const read = (q: string, congress = 119) => parseQuery(q, { congress, current: 119, year: 2026 });

test('the sentences', () => {
  expect(noMatch('%%')).toBe('Nothing matches “%%”. Try a record number, a name or a state.');
  expect(noMemberMatch('zz')).toBe('No members match “zz”. Try a last name or a state.');
  expect(memberSummary(1)).toBe('1 member matches. Open the name to see the record.');
  expect(memberSummary(12)).toBe('12 members match. Add a first name to narrow them.');
  expect(memberSummary(30)).not.toContain('are listed');
  expect(memberSummary(1234)).toBe('1,234 members match. The first 30 are listed. Add a first name to narrow them.');
  expect(listedNote(false, 119)).toBe('');
  expect(listedNote(true, 119)).toBe('No Congress was given, so the 4 most recent up to the 119th are listed.');
  expect(congressGovLabel('x')).toBe('Search congress.gov for “x”');
  expect(membersTitle(119)).toBe('Members of the 119th Congress');
  expect(exampleText('hr3684')).toBe('hr3684');
  expect(exampleText(SEARCH_EXAMPLES.at(-1)!.ex[0])).toBe('A bill page on congress.gov');
});

test('a bill on the demo key is linked, unread', () => {
  const [bill] = read('hr 1');
  if (bill.kind !== 'bill') throw new Error(bill.kind);
  expect(billSectionTitle(bill)).toBe('H.R. 1 in recent Congresses');
  expect(demoBillRow(bill, 118)).toEqual({ key: '118', number: 'H.R. 1', title: 'H.R. 1 in the 118th Congress', href: '/bill/118/hr/1', meta: 'Details are skipped on the demo key.' });
});

test('records listed from the reading itself', () => {
  const [amendments] = searchSections(read('S.Amdt. 2137'), 119);
  expect(amendments.title).toBe('S.Amdt. 2137 in recent Congresses');
  expect(amendments.rows.map((r) => r.href)).toEqual([119, 118, 117, 116].map((c) => `/amendment/${c}/samdt/2137`));
  // one with its Congress opens directly, but is still a row
  expect(searchSections(read('117 samdt 2137'), 119)[0].rows).toHaveLength(1);
  expect(searchSections(read('PN1272-5'), 119)[0]).toMatchObject({ title: 'Nominations', rows: [{ number: 'PN1272-5', title: 'Nomination in the 119th Congress', href: '/nomination/119/1272-5' }] });
  expect(searchSections(read('Treaty Doc. 117-1'), 119)[0]).toMatchObject({ title: 'Treaties', rows: [{ number: 'Treaty Doc. 117-1', title: 'Treaty of the 117th Congress', href: '/treaty/117/1' }] });
  expect(searchSections(read('Oregon'), 119)[0]).toMatchObject({ title: 'Members by state', rows: [{ number: 'OR', title: 'Members from Oregon', href: '/members?state=OR' }] });
  expect(searchSections(read('https://www.congress.gov/member/x/W000817'), 119)[0]).toMatchObject({ title: 'Link', rows: [{ title: 'Member W000817', href: '/member/W000817' }] });
});

test('roll calls are a section a chamber; an old House vote is on the Clerk’s site', () => {
  const sections = searchSections(read('roll 369', 118), 118);
  expect(sections.map((s) => [s.title, s.rows.length])).toEqual([
    ['House roll calls', 2],
    ['Senate roll calls', 2],
  ]);
  expect(sections[0].rows[0]).toMatchObject({ number: 'Roll 369', title: 'House roll call 369, 118th Congress, 1st session', meta: undefined });
  expect(searchSections(read('house vote 5', 100), 100)[0].rows[0].meta).toBe('On the site of the Clerk of the House.');
});

test('member names, bills and links with no page are not listed here', () => {
  for (const q of ['warren', 'hr 1', 'https://www.congress.gov/nothing-here']) expect(searchSections(read(q), 119)).toEqual([]);
});
