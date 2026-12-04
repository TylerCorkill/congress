import { describe, expect, it } from 'vitest';
import { SECTION, SECTIONS, activeTab, sectionOf, sectionOfCollection } from './sections';

describe('sections', () => {
  it('has six sections, keyed', () => {
    expect(SECTIONS.map((s) => s.key)).toEqual(['bills', 'members', 'votes', 'committees', 'senate', 'record']);
    expect(SECTION.record.tabs.find((t) => t.collection === 'crs')?.byCongress).toBe(false);
  });

  it('finds the section of a collection', () => {
    expect(sectionOfCollection('house-votes')?.key).toBe('votes');
    expect(sectionOfCollection('treaties')?.key).toBe('senate');
    expect(sectionOfCollection('nope')).toBeUndefined();
  });

  it.each([
    ['/', 'bills'],
    ['/browse/amendments', 'bills'],
    ['/browse/committees', 'committees'],
    ['/members', 'members'],
    ['/member/X', 'members'],
    ['/fingerprint/118', 'members'],
    ['/votes', 'votes'],
    ['/vote/senate/118/1/1', 'votes'],
    ['/house-vote/118/1/1', 'votes'],
    ['/nomination/118/1', 'senate'],
    ['/crsreport/R1', 'record'],
  ])('sectionOf(%s) is %s', (path, key) => {
    expect(sectionOf(path)?.key).toBe(key);
  });

  it('has no section for the hub, search or unknown paths', () => {
    expect(sectionOf('/browse')).toBeUndefined();
    expect(sectionOf('/search')).toBeUndefined();
    expect(sectionOf('/nope')).toBeUndefined();
  });

  it('picks the active tab, query tabs first', () => {
    const v = SECTION.votes;
    expect(activeTab(v, '/votes', new URLSearchParams('chamber=house'))?.label).toBe('House');
    expect(activeTab(v, '/votes', new URLSearchParams('chamber=senate&x=1'))?.label).toBe('Senate');
    expect(activeTab(v, '/votes', new URLSearchParams(''))?.label).toBe('All roll calls');
    expect(activeTab(v, '/other', new URLSearchParams(''))).toBeUndefined();
    expect(activeTab(SECTION.bills, '/', new URLSearchParams('congress=118'))?.label).toBe('Bills');
  });
});
