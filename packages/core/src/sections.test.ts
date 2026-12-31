import { describe, expect, test } from '@jest/globals';
import { COLLECTIONS } from './browse/collections';
import { SECTION, SECTIONS, activeTab, sectionOf, sectionOfCollection } from './sections';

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
