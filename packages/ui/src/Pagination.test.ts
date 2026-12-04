import { expect, test } from '@jest/globals';
import { pageList } from './Pagination.types';

test('pageList keeps the ends and the current page with its neighbors (0 is a gap)', () => {
  expect(pageList(5, 10)).toEqual([1, 0, 4, 5, 6, 0, 10]);
});
