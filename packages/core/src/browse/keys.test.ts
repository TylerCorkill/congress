import { expect, test } from '@jest/globals';
import { COLLECTIONS } from './collections';
import { COLLECTION_KEYS } from './keys';

test('COLLECTION_KEYS stays in step with COLLECTIONS', () => {
  expect([...COLLECTION_KEYS].sort()).toEqual(Object.keys(COLLECTIONS).sort());
});
