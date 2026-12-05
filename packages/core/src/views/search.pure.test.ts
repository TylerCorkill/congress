import { expect, test } from '@jest/globals';
import { SEARCH_EXAMPLES, SEARCH_RECENT, recentCongresses } from './search';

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
