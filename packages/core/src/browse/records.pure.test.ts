import { describe, expect, test } from '@jest/globals';
import { RECORD_SHORT, isPdf, pageRange, recordSectionCards, recordSectionKey } from './records';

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

test.each([
  ['S1', 'S10', 'S1–S10'], ['S1', 'S1', 'S1'], ['S1', undefined, 'S1'], [5, 9, '5–9'], [undefined, 'S9', ''], ['', '', ''], [undefined, undefined, ''],
])('pageRange(%s, %s) = %s', (a, b, out) => {
  expect(pageRange(a, b)).toBe(out);
});

describe('recordSectionCards', () => {
  const link = (type: string, url: string) => ({ type, url });
  test('merges parts of a section, sizes bars against the longest, and numbers duplicate links', () => {
    const cards = recordSectionCards([
      { name: 'Senate', startPage: 'S1', endPage: 'S10', text: [link('PDF', 'https://x/a.pdf'), link('Formatted Text', 'https://x/a.htm')] },
      { name: 'Senate (continued)', startPage: 'S11', endPage: 'S20', text: [link('PDF', 'https://x/b.pdf'), link('PDF', 'https://x/b.pdf'), link('Formatted Text', 'ftp://bad'), link('Formatted Text', 'https://x/b.htm')] },
      { name: 'House', startPage: 'H1', endPage: 'H5', text: [link('PDF', 'https://x/h.pdf')] },
      { name: 'Daily Digest', startPage: 'D1', endPage: 'D1', text: null },
    ]);
    expect(cards.map((c) => [c.key, c.name, c.range, c.pages])).toEqual([
      ['senate', 'Senate', 'S1–S20', 20],
      ['house', 'House', 'H1–H5', 5],
      ['digest', 'Daily Digest', 'D1', 1],
    ]);
    expect(cards[0].share).toBe(1);
    expect(cards[1].share).toBe(0.25);
    expect(cards.map((c) => c.color)).toEqual(['var(--text)', 'var(--mark)', 'var(--scale-2)']);
    expect(cards[0].pdf).toEqual([{ url: 'https://x/a.pdf', label: 'PDF 1' }, { url: 'https://x/b.pdf', label: 'PDF 2' }]);
    expect(cards[0].text).toEqual([{ url: 'https://x/a.htm', label: 'Text 1' }, { url: 'https://x/b.htm', label: 'Text 2' }]);
    expect(cards[1].pdf).toEqual([{ url: 'https://x/h.pdf', label: 'PDF' }]);
    expect(cards[1].text).toEqual([]);
    expect(recordSectionCards([{ name: 'Senate', startPage: 'S1', endPage: 'S2', text: [link('Formatted Text', 'https://x/only.htm')] }])[0].text).toEqual([{ url: 'https://x/only.htm', label: 'Text' }]);
  });
  test('an unrecognised section keeps its own name and a neutral colour; a section with no pages', () => {
    const cards = recordSectionCards([{ name: 'Front Matter' }, { startPage: 'F1' }, { name: 'Front Matter', startPage: 'F1', endPage: 'F4' }]);
    expect(cards.map((c) => [c.key, c.name, c.pages, c.color])).toEqual([
      [null, 'Front Matter', 4, 'var(--c-other)'],
      [null, 'Section', 0, 'var(--c-other)'],
    ]);
    expect(cards[0].range).toBe('');
  });
  test('an empty list', () => {
    expect(recordSectionCards([])).toEqual([]);
  });
  test('all sections without page counts do not divide by zero', () => {
    expect(recordSectionCards([{ name: 'Senate' }])[0].share).toBe(0);
  });
});
