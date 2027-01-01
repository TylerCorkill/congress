import { describe, expect, test } from '@jest/globals';
import { SECTIONS } from '../sections';
import { HUB } from './collection';

describe('HUB', () => {
  test('one card per section', () => {
    expect(HUB.map((s) => [s.key, s.n, s.name])).toEqual(SECTIONS.map((s) => [s.key, s.n, s.name]));
  });
  test('the links, their names and order, and each section’s introduction', () => {
    expect(HUB.map((s) => [s.name, s.blurb, s.links.map((l) => `${l.title} ${l.href}`)])).toEqual([
      ['Bills', 'What members propose, and how far it gets.', ['Bills /', 'Amendments /browse/amendments', 'Summaries /browse/summaries', 'Laws /?type=law']],
      ['Members', 'Who serves, where they are from and what they work on.', ['All members /members']],
      ['Votes', 'Every recorded vote in both chambers.', ['All roll calls /votes', 'House /votes?chamber=house', 'Senate /votes?chamber=senate']],
      [
        'Committees',
        'Where bills are studied before the floor.',
        ['Committees /browse/committees', 'Reports /browse/reports', 'Prints /browse/prints', 'Meetings /browse/meetings', 'Hearings /browse/hearings'],
      ],
      ['Senate', 'Business that belongs to the Senate alone.', ['Nominations /browse/nominations', 'Treaties /browse/treaties', 'Communications /browse/senate-communications']],
      [
        'Record',
        'The printed proceedings, research and letters from agencies.',
        [
          'Daily Record /browse/daily-record',
          'Bound Record /browse/bound-record',
          'CRS reports /browse/crs',
          'House communications /browse/house-communications',
          'Requirements /browse/requirements',
          'Congresses /browse/congresses',
        ],
      ],
    ]);
  });
  test('every link has a blurb', () => {
    for (const s of HUB) for (const l of s.links) expect(l.blurb).toBeTruthy();
  });
});
