import { describe, expect, test } from '@jest/globals';
import { COLLECTIONS } from './browse/collections';
import { SECTION, SECTIONS, activeTab, currentTab, sectionOf, sectionOfCollection } from './sections';

test('SECTION indexes every section by key', () => {
  expect(Object.keys(SECTION)).toEqual(SECTIONS.map((s) => s.key));
  expect(SECTION.votes.name).toBe('Votes');
});

test('every collection tab names a real collection, and every collection but house-votes has a tab', () => {
  const tabbed: string[] = SECTIONS.flatMap((s) => s.tabs.flatMap((t) => (t.collection ? [t.collection] : [])));
  for (const k of tabbed) expect(Object.keys(COLLECTIONS)).toContain(k);
  expect(Object.keys(COLLECTIONS).filter((k) => !tabbed.includes(k))).toEqual(['house-votes']);
});

describe('sectionOfCollection', () => {
  test.each([
    ['house-votes', 'votes'], ['amendments', 'bills'], ['nominations', 'senate'], ['daily-record', 'record'], ['hearings', 'committees'],
  ])('%s', (key, section) => {
    expect(sectionOfCollection(key)?.key).toBe(section);
  });
  test('unknown', () => {
    expect(sectionOfCollection('nope')).toBeUndefined();
  });
});

describe('sectionOf', () => {
  test.each([
    ['/', 'bills'], ['', 'bills'], ['/bill/119/hr/1', 'bills'], ['/amendment/119/samdt/1', 'bills'],
    ['/members', 'members'], ['/member/W000817', 'members'], ['/fingerprint/119', 'members'],
    ['/votes', 'votes'], ['/house-vote/119/1/1', 'votes'], ['/vote/senate/119/1/1', 'votes'],
    ['/browse/reports', 'committees'], ['/browse/house-votes', 'votes'], ['/committee/senate/ssju00', 'committees'],
    ['/nomination/119/1', 'senate'], ['/house-communication/119/ec/1', 'record'],
  ])('%s', (path, key) => {
    expect(sectionOf(path)?.key).toBe(key);
  });
  test.each(['/browse', '/search', '/nope', '/browse/nope'])('%s has none', (path) => {
    expect(sectionOf(path)).toBeUndefined();
  });
});

describe('activeTab', () => {
  const votes = SECTION.votes;
  const q = (s: string) => new URLSearchParams(s);
  test('a fixed-query tab matches when its params match', () => {
    expect(activeTab(votes, '/votes', q('chamber=house'))?.label).toBe('House');
    expect(activeTab(votes, '/votes', q('chamber=senate&session=1'))?.label).toBe('Senate');
  });
  test('the bare path matches when no other tab does', () => {
    expect(activeTab(votes, '/votes', q(''))?.label).toBe('All roll calls');
    expect(activeTab(votes, '/votes', q('chamber=joint'))?.label).toBe('All roll calls');
  });
  test('a section with one tab per path', () => {
    expect(activeTab(SECTION.bills, '/browse/amendments', q(''))?.label).toBe('Amendments');
  });
  test('no tab for the path', () => {
    expect(activeTab(votes, '/elsewhere', q(''))).toBeUndefined();
  });
});

describe('currentTab', () => {
  const none = new URLSearchParams();

  test.each(SECTIONS.flatMap((s) => s.details.map((d) => [d, s.key] as const)))('the %s page has a tab of its section (%s), or none for Members', (head, key) => {
    const section = SECTION[key];
    const tab = currentTab(section, `/${head}/119/1`, none);
    if (key === 'members') expect(tab).toBeUndefined();
    else expect(section.tabs).toContain(tab);
  });

  test('every tab record is a detail route of its section, listed once', () => {
    for (const s of SECTIONS) {
      const records = s.tabs.flatMap((t) => t.records ?? []);
      expect([...records].sort()).toEqual(s.key === 'members' ? [] : [...s.details].sort());
    }
  });

  test.each([
    ['/bill/119/hr/1', 'Bills'], ['/amendment/119/samdt/1', 'Amendments'],
    ['/house-vote/119/1/1', 'All roll calls'], ['/vote/senate/119/1/1', 'All roll calls'],
    ['/committee/senate/ssju00', 'Committees'], ['/committee-report/119/hrpt/1', 'Reports'], ['/committee-print/119/house/1', 'Prints'],
    ['/committee-meeting/119/house/1', 'Meetings'], ['/hearing/119/house/1', 'Hearings'],
    ['/nomination/119/1', 'Nominations'], ['/treaty/119/1', 'Treaties'], ['/senate-communication/119/ec/1', 'Communications'],
    ['/daily-congressional-record/171/1', 'Daily Record'], ['/bound-congressional-record/1990/1/23', 'Bound Record'],
    ['/crsreport/R1', 'CRS reports'], ['/house-communication/119/ec/1', 'House comms'], ['/house-requirement/1', 'Requirements'],
  ])('%s marks %s', (path, label) => {
    expect(currentTab(sectionOf(path)!, path, none)?.label).toBe(label);
  });

  test('a list page keeps its active tab', () => {
    expect(currentTab(SECTION.votes, '/votes', new URLSearchParams('chamber=house'))?.label).toBe('House');
    expect(currentTab(SECTION.votes, '/elsewhere', none)).toBeUndefined();
  });
});

