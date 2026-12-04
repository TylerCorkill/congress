import { describe, expect, it } from 'vitest';
import { num, str, validId } from './params';
import { ALLOWED_ATTRIBUTES, ALLOWED_TAGS, isAllowedTag } from './sanitize';

describe('params', () => {
  it('reads strings', () => {
    expect(str({ a: 'x' }, 'a')).toBe('x');
    expect(str({ a: ['y', 'z'] }, 'a')).toBe('y');
    expect(str({ a: [] }, 'a')).toBe('');
    expect(str({}, 'a')).toBe('');
  });
  it('reads positive integers', () => {
    expect(num({ a: '12' }, 'a')).toBe(12);
    expect(num({ a: '12.9' }, 'a')).toBe(12);
    expect(num({ a: '0' }, 'a', 5)).toBe(5);
    expect(num({ a: '-3' }, 'a')).toBe(0);
    expect(num({ a: 'x' }, 'a', 7)).toBe(7);
    expect(num({ a: 'Infinity' }, 'a', 7)).toBe(7);
    expect(num({}, 'a')).toBe(0);
  });
  it('validates IDs', () => {
    expect(validId('119', 'hr', '1272-5')).toBe(true);
    expect(validId()).toBe(true);
    expect(validId('a/b')).toBe(false);
    expect(validId('ok', '')).toBe(false);
    expect(validId('a.b')).toBe(false);
  });
});

describe('sanitize allowlist', () => {
  it('allows only basic formatting tags, in any case', () => {
    for (const t of ['p', 'B', 'strong', 'i', 'em', 'ul', 'ol', 'li', 'br', 'h3', 'H4']) expect(isAllowedTag(t)).toBe(true);
    for (const t of ['a', 'script', 'style', 'img', 'div', 'span', 'h1', 'iframe', 'table']) expect(isAllowedTag(t)).toBe(false);
    expect(ALLOWED_TAGS.size).toBe(11);
    expect(ALLOWED_ATTRIBUTES.size).toBe(0);
  });
});
