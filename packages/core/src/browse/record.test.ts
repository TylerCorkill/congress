import { describe, expect, test } from '@jest/globals';
import { pageNum, recordPages } from './record';

test.each([['S1234', 1234], ['H12', 12], ['E1', 1], ['', 0], [undefined, 0], ['abc', 0], [77, 77]])('pageNum(%s)', (p, n) => {
  expect(pageNum(p)).toBe(n);
});

describe('recordPages', () => {
  test('sums page counts by part', () => {
    const issue = {
      fullIssue: {
        sections: [
          { name: 'Senate', startPage: 'S1', endPage: 'S10' },
          { name: 'Senate (cont.)', startPage: 'S11', endPage: 'S12' },
          { name: 'House of Representatives', startPage: 'H1', endPage: 'H5' },
          { name: 'Extensions of Remarks', startPage: 'E1', endPage: 'E1' },
          { name: 'Daily Digest', startPage: 'D1', endPage: 'D4' },
          { name: 'Front matter', startPage: 'F1', endPage: 'F2' },
          { name: 'Senate', startPage: 'S20' },
          { startPage: 'S1', endPage: 'S2' },
          { name: 'House', startPage: 'H9', endPage: 'H1' },
        ],
      },
    } as never;
    expect(recordPages(issue)).toEqual({ senate: 12, house: 6, ext: 1, digest: 4 });
  });
  test('missing sections', () => {
    const none = { senate: 0, house: 0, ext: 0, digest: 0 };
    expect(recordPages({ fullIssue: {} } as never)).toEqual(none);
    expect(recordPages({} as never)).toEqual(none);
    expect(recordPages(undefined as never)).toEqual(none);
  });
});
