import { describe, expect, test } from '@jest/globals';
import { SECTIONS } from '../sections';
import { HUB } from './collection';

describe('HUB', () => {
  test('one card per section', () => {
    expect(HUB.map((s) => [s.key, s.n, s.name])).toEqual(SECTIONS.map((s) => [s.key, s.n, s.name]));
  });
  test('the Votes tab itself is left out; Bills gains a Laws link', () => {
    const hrefs = (key: string) => HUB.find((s) => s.key === key)!.links.map((l) => l.href);
    expect(hrefs('votes')).toEqual(['/votes?chamber=house', '/votes?chamber=senate']);
    expect(hrefs('bills')).toEqual(['/', '/browse/amendments', '/browse/summaries', '/?type=law']);
  });
  test('titles: the hub override, else the collection title, else the tab label', () => {
    const link = (key: string, href: string) => HUB.find((s) => s.key === key)!.links.find((l) => l.href === href)!;
    expect(link('bills', '/').title).toBe('Bills and resolutions');
    expect(link('members', '/members').title).toBe('Members of Congress');
    expect(link('votes', '/votes?chamber=house').title).toBe('House roll calls');
    expect(link('bills', '/browse/amendments').title).toBe('Amendments');
    expect(link('record', '/browse/daily-record').title).toBe('Congressional Record');
    // a tab with neither: the extra "Laws" link
    expect(link('bills', '/?type=law')).toEqual({ href: '/?type=law', title: 'Laws', blurb: 'Bills that became public or private law.' });
  });
  test('every link has a blurb', () => {
    for (const s of HUB) for (const l of s.links) expect(l.blurb).toBeTruthy();
  });
});
