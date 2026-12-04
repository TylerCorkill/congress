import { expect, test } from '@jest/globals';
import { ALLOWED_ATTRIBUTES, ALLOWED_TAGS, isAllowedTag } from './sanitize';

test('isAllowedTag is case-insensitive and rejects everything off the list', () => {
  for (const t of ALLOWED_TAGS) {
    expect(isAllowedTag(t)).toBe(true);
    expect(isAllowedTag(t.toLowerCase())).toBe(true);
  }
  for (const t of ['script', 'a', 'img', 'div', 'style', 'iframe']) expect(isAllowedTag(t)).toBe(false);
});

test('no attributes are allowed', () => {
  expect(ALLOWED_ATTRIBUTES.size).toBe(0);
});
