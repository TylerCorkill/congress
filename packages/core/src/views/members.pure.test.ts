import { describe, expect, test } from '@jest/globals';
import type { MemberListItem } from '@congress/api/types';
import { isCurrentMember, memberChamber } from './members';

type Term = { chamber?: string; startYear?: number; endYear?: number };
const m = (...terms: Term[]) => ({ terms: { item: terms } }) as unknown as MemberListItem;

describe('isCurrentMember', () => {
  test.each([
    [m({ chamber: 'Senate', startYear: 2013 }), true],
    [m({ chamber: 'Senate', startYear: 2013, endYear: 2019 }, { chamber: 'House', startYear: 2021 }), true],
    [m({ chamber: 'Senate', startYear: 2013, endYear: 2019 }), false],
    // the latest term decides, whatever order the API lists them in
    [m({ chamber: 'House', startYear: 2021 }, { chamber: 'Senate', startYear: 2013, endYear: 2019 }), true],
    [m(), false],
    [{} as MemberListItem, false],
    [{ terms: {} } as MemberListItem, false],
  ])('%j', (member, out) => {
    expect(isCurrentMember(member)).toBe(out);
  });
  test('terms without a start year sort first', () => {
    expect(isCurrentMember(m({ chamber: 'House', endYear: 2001 }, { chamber: 'House', startYear: 2003 }))).toBe(true);
    expect(isCurrentMember(m({ chamber: 'House', startYear: 2003 }, { chamber: 'House', endYear: 2001 }))).toBe(true);
  });
});

describe('memberChamber', () => {
  const both = m({ chamber: 'House of Representatives', startYear: 2005, endYear: 2011 }, { chamber: 'Senate', startYear: 2011 });
  test('without a Congress: the latest term', () => {
    expect(memberChamber(both)).toBe('Senate');
    expect(memberChamber(m({ chamber: 'House of Representatives', startYear: 2005 }))).toBe('House');
  });
  test('with a Congress: the term during it, else the latest', () => {
    expect(memberChamber(both, 110)).toBe('House'); // 2007
    expect(memberChamber(both, 117)).toBe('Senate'); // 2021
    expect(memberChamber(both, 60)).toBe('Senate'); // none during: latest
  });
  test('a term open at the Congress start, with no start year', () => {
    expect(memberChamber(m({ chamber: 'Senate', endYear: 2020 }), 115)).toBe('Senate');
  });
  test('no terms: House', () => {
    expect(memberChamber(m())).toBe('House');
    expect(memberChamber({} as MemberListItem, 118)).toBe('House');
    expect(memberChamber(m({}))).toBe('House');
  });
});
