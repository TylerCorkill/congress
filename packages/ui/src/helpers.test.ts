import { countOf } from './Tabs.types';
import { describe, expect, test } from '@jest/globals';
import { buttonClass, cardClass, fieldBoxFor, fieldLabelFor, fieldBox, fieldLabel } from './classes';
import { cx } from './cx';
import { initials, AVATAR_PX } from './Avatar.types';
import { barMax, barWidth } from './DivergingBars.types';
import { hasBody, hasValue } from './Card.types';
import { pageList } from './Pagination.types';
import { partyOf } from './Pill.types';
import { shareAt, sharePct } from './ShareBars.types';

describe('classes and cx', () => {
  test('cx drops falsy values', () => {
    expect(cx('a', false, null, undefined, 'b')).toBe('a b');
  });
  test('buttonClass has a default and per-variant classes', () => {
    expect(buttonClass()).toBe(buttonClass('secondary'));
    expect(buttonClass('primary')).toContain('bg-button');
    expect(buttonClass('quiet')).toContain('text-accent');
    expect(cardClass).toContain('rounded-card');
  });
  test('field helpers pick the navy variants', () => {
    expect(fieldBoxFor()).toBe(fieldBox);
    expect(fieldBoxFor('navy')).toContain('bg-navy-field');
    expect(fieldLabelFor()).toBe(fieldLabel);
    expect(fieldLabelFor('navy')).toContain('text-on-navy-muted');
  });
});

describe('types helpers', () => {
  test('initials', () => {
    expect(AVATAR_PX.lg).toBe(96);
    expect(initials('Rep. Jane Q Public')).toBe('JQ');
    expect(initials('Smith, John')).toBe('SJ');
    expect(initials('Sen. Cher')).toBe('C');
    expect(initials()).toBe('');
  });
  test('barWidth', () => {
    expect(barWidth(0, 10)).toBe(0);
    // the 2px floor is each drawing's min width
    expect(barWidth(1, 1000)).toBe(0.1);
    expect(barWidth(5, 10)).toBe(50);
    expect(barMax([])).toBe(1);
    expect(barMax([{ key: 'a', label: 'A', left: 3, right: 7 }])).toBe(7);
  });
  test('hasBody / hasValue', () => {
    expect(hasBody(null)).toBe(false);
    expect(hasBody(false)).toBe(false);
    expect(hasBody('')).toBe(false);
    expect(hasBody('x')).toBe(true);
    expect(hasValue(0)).toBe(true);
    expect(hasValue('')).toBe(false);
    expect(hasValue('a')).toBe(true);
  });
  test('pageList covers gaps of one and many', () => {
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageList(4, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pageList(1, 10)).toEqual([1, 2, 0, 10]);
  });
  test('partyOf', () => {
    expect(partyOf('Democratic')).toBe('D');
    expect(partyOf('r')).toBe('R');
    expect(partyOf('Independent')).toBe('I');
    expect(partyOf(null)).toBe('I');
  });
  test('share helpers', () => {
    expect(sharePct(0.456)).toBe('46%');
    expect(shareAt(0.5, 1)).toBe(50);
    expect(shareAt(0.5, 0.2)).toBe(100);
    expect(shareAt(-1, 1)).toBe(0);
  });
});

describe('countOf', () => {
  test('separates thousands in numbers and leaves strings alone', () => {
    expect(countOf(1234)).toBe('1,234');
    expect(countOf(0)).toBe('0');
    expect(countOf('1234')).toBe('1234');
  });
});
