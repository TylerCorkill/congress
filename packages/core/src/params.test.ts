import { describe, expect, test } from '@jest/globals';
import { num, str, validId } from './params';

describe('str', () => {
  test.each([
    [{ a: 'x' }, 'x'], [{ a: ['x', 'y'] }, 'x'], [{ a: [] }, ''], [{ a: undefined }, ''], [{}, ''], [{ a: '' }, ''],
  ])('%j', (sp, out) => {
    expect(str(sp, 'a')).toBe(out);
  });
});

describe('num', () => {
  test.each([
    ['5', 5], ['5.9', 5], ['0', 0], ['-3', 0], ['abc', 0], ['', 0], ['Infinity', 0],
  ])('%s', (v, out) => {
    expect(num({ a: v }, 'a')).toBe(out);
  });
  test('fallback', () => {
    expect(num({}, 'a', 7)).toBe(7);
    expect(num({ a: '2' }, 'a', 7)).toBe(2);
    expect(num({ a: ['3', '4'] }, 'a')).toBe(3);
  });
});

test('validId', () => {
  expect(validId('abc', 'A-1')).toBe(true);
  expect(validId()).toBe(true);
  expect(validId('a b')).toBe(false);
  expect(validId('ok', 'a/b')).toBe(false);
  expect(validId('')).toBe(false);
});
