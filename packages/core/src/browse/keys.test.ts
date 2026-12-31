import { expect, test } from '@jest/globals';
import { COLLECTIONS } from './collections';
import { COLLECTION_KEYS, isCollectionKey } from './keys';

test('COLLECTION_KEYS stays in step with COLLECTIONS', () => {
  expect([...COLLECTION_KEYS].sort()).toEqual(Object.keys(COLLECTIONS).sort());
});

test('isCollectionKey', () => {
  expect(COLLECTION_KEYS.every(isCollectionKey)).toBe(true);
  expect(isCollectionKey('nope')).toBe(false);
});
