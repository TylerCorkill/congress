import { describe, expect, test } from '@jest/globals';
import { pagerState } from './Pager.types';

describe('pagerState', () => {
  test('first, middle and last page', () => {
    expect(pagerState(0, 20, 50)).toEqual({ count: 'Page 1 of 3', previous: undefined, next: 20 });
    expect(pagerState(20, 20, 50)).toEqual({ count: 'Page 2 of 3', previous: 0, next: 40 });
    expect(pagerState(40, 20, 50)).toEqual({ count: 'Page 3 of 3', previous: 20, next: undefined });
  });

  test('nothing when everything fits on one page, or there is nothing', () => {
    expect(pagerState(0, 20, 15)).toBeNull();
    expect(pagerState(0, 20, 20)).toBeNull();
    expect(pagerState(0, 20, 0)).toBeNull();
    expect(pagerState(40, 20, 0)).toBeNull();
  });

  test('a total that divides evenly has no empty last page', () => {
    expect(pagerState(20, 20, 40)).toEqual({ count: 'Page 2 of 2', previous: 0, next: undefined });
  });

  test('past the end: the last page number, and back to the last real page', () => {
    expect(pagerState(200, 20, 50)).toEqual({ count: 'Page 3 of 3', previous: 40, next: undefined });
    expect(pagerState(40, 20, 40)).toEqual({ count: 'Page 2 of 2', previous: 20, next: undefined });
    expect(pagerState(40, 20, 10)).toEqual({ count: 'Page 1 of 1', previous: 0, next: undefined });
  });

  test('an offset between pages never goes below 0; numbers have commas', () => {
    expect(pagerState(5, 20, 50)?.previous).toBe(0);
    expect(pagerState(20640, 20, 20650)?.count).toBe('Page 1,033 of 1,033');
  });
});
