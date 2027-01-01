import { expect, test } from '@jest/globals';
import { RECORD_SHORT, isPdf, recordSectionKey } from './records';

test.each([
  ['Senate', 'senate'], ['SENATE (continued)', 'senate'], ['House of Representatives', 'house'], ['Extensions of Remarks', 'ext'], ['Daily Digest', 'digest'],
  ['Front Matter', null], ['', null], [undefined, null],
])('recordSectionKey(%s)', (name, key) => {
  expect(recordSectionKey(name)).toBe(key);
});

test('constants', () => {
  expect(RECORD_SHORT).toEqual({ senate: 'Senate', house: 'House', ext: 'Extensions', digest: 'Digest' });
});

test('isPdf', () => {
  expect(isPdf({ type: 'PDF' })).toBe(true);
  expect(isPdf({ type: 'Formatted Text' })).toBe(false);
  expect(isPdf({})).toBe(false);
});
