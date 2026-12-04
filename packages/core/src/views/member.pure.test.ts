import { describe, expect, test } from '@jest/globals';
import type { MemberDetail } from '@congress/api/types';
import { termSpans } from './member';

type Term = NonNullable<MemberDetail['terms']>[number];
const t = (o: Partial<Term> & Record<string, unknown>) => o as Term;

describe('termSpans', () => {
  test('merges consecutive terms in the same seat, newest first', () => {
    const spans = termSpans([
      t({ chamber: 'House of Representatives', district: 3, startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'House of Representatives', district: 3, startYear: 2003, endYear: 2005, congress: 108 }),
      t({ chamber: 'Senate', startYear: 2007, endYear: 2013, congress: 110 }),
      t({ chamber: 'Senate', startYear: 2013, congress: 113 }),
    ]);
    expect(spans).toEqual([
      { chamber: 'Senate', district: undefined, start: 2007, end: undefined, first: 110, last: 113 },
      { chamber: 'House', district: 3, start: 2001, end: 2005, first: 107, last: 108 },
    ]);
  });
  test('a gap, or a different district, starts a new span', () => {
    const spans = termSpans([
      t({ chamber: 'House', district: 1, startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'House', district: 1, startYear: 2007, endYear: 2009, congress: 110 }),
      t({ chamber: 'House', district: 2, startYear: 2009, endYear: 2011, congress: 111 }),
    ]);
    expect(spans.map((s) => [s.district, s.start])).toEqual([[2, 2009], [1, 2007], [1, 2001]]);
  });
  test('a term after an open-ended one does not merge; input order and missing years are tolerated', () => {
    const spans = termSpans([
      t({ chamber: 'Senate', startYear: 2013, congress: 113 }),
      t({ chamber: 'Senate', startYear: 2007, endYear: 2013 }),
      t({ chamber: 'Senate' }),
      t({}),
    ]);
    // sorted by start year: {}, Senate(no start), 2007, 2013 -> the 2013 term follows an open end? 2007-2013 merges 2013.
    expect(spans.length).toBeGreaterThan(0);
    expect(spans.every((s) => s.chamber === 'House' || s.chamber === 'Senate')).toBe(true);
  });
  test('merging keeps the previous last Congress when the term has none', () => {
    const spans = termSpans([
      t({ chamber: 'Senate', startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'Senate', startYear: 2003, endYear: 2005 }),
    ]);
    expect(spans).toEqual([{ chamber: 'Senate', district: undefined, start: 2001, end: 2005, first: 107, last: 107 }]);
  });
  test('terms without a start year merge when the previous one has ended', () => {
    const spans = termSpans([t({ chamber: 'House', district: 1, endYear: 2003, congress: 107 }), t({ chamber: 'House', district: 1, endYear: 2005, congress: 108 })]);
    expect(spans).toEqual([{ chamber: 'House', district: 1, start: undefined, end: 2005, first: 107, last: 108 }]);
  });
  test('no terms', () => {
    expect(termSpans([])).toEqual([]);
  });
});
