import { describe, expect, test } from '@jest/globals';
import type { MemberListItem } from '@congress/api/types';
import { currentCongress, ordinal } from '../format';
import { memberSeat, membersCount, membersIntro, memberTag } from './memberWords';

const C = currentCongress();
const m = (o: Partial<MemberListItem>) => ({ name: 'Doe, Jane', ...o }) as MemberListItem;

describe('memberTag', () => {
  test('party and state, or the party alone', () => {
    expect(memberTag(m({ partyName: 'Democratic', state: 'North Carolina' }))).toBe('(D-NC)');
    expect(memberTag(m({}))).toBe('(I)');
  });
});

describe('memberSeat', () => {
  test.each([
    ['Senate', 'Oregon', undefined, 'Senator'],
    ['House', 'Texas', 12, 'Representative, district 12'],
    ['House', 'Vermont', 0, 'Representative'],
    ['House', 'Vermont', undefined, 'Representative'],
    ['House', 'District of Columbia', undefined, 'Delegate'],
    ['House', 'American Samoa', undefined, 'Delegate'],
    ['House', 'Guam', undefined, 'Delegate'],
    ['House', 'Northern Mariana Islands', undefined, 'Delegate'],
    ['House', 'Virgin Islands', undefined, 'Delegate'],
    ['House', 'Puerto Rico', undefined, 'Resident Commissioner'],
  ] as const)('%s %s %s', (chamber, state, district, seat) => {
    expect(memberSeat(m({ state, district }), chamber, false)).toBe(seat);
  });

  test('former members say so', () => {
    expect(memberSeat(m({}), 'Senate', true)).toBe('Senator. Former member');
  });
});

describe('membersIntro', () => {
  const now = `the ${ordinal(C)} Congress`;
  const then = `the ${ordinal(C - 1)} Congress`;
  const of = (count: number, status: 'current' | 'former' | 'all', state = '', congress = C) => membersIntro({ count, status, state, congress });

  test('nobody has no intro', () => {
    expect(of(0, 'current')).toBe('');
  });

  test('current, with and without a state', () => {
    expect(of(537, 'current')).toBe(`The 537 people serving in ${now}.`);
    expect(of(38, 'current', 'TX')).toBe(`The 38 people serving from Texas in ${now}.`);
    expect(of(1, 'current')).toBe(`The one person serving in ${now}.`);
  });

  test('everyone and former', () => {
    expect(of(556, 'all')).toBe(`The 556 people who have served in ${now}, including those who left early.`);
    expect(of(1, 'all', 'TX')).toBe(`The one person who has served from Texas in ${now}, including those who left early.`);
    expect(of(1556, 'all', '', C - 1)).toBe(`The 1,556 people who served in ${then}, including those who left early.`);
    expect(of(19, 'former')).toBe(`The 19 people who served in ${now} and have since left.`);
    expect(of(1, 'former')).toBe(`The one person who served in ${now} and has since left.`);
  });

  test('current members of a past Congress', () => {
    expect(of(210, 'current', '', C - 1)).toBe(`The 210 people from ${then} who are still serving.`);
    expect(of(1, 'current', 'TX', C - 1)).toBe(`The one person from Texas in ${then} who is still serving.`);
  });
});

describe('membersCount', () => {
  test('the range on the page', () => {
    expect(membersCount(0, 50, 537)).toBe('Showing 1 to 50 of 537 members');
    expect(membersCount(1000, 50, 1020)).toBe('Showing 1,001 to 1,020 of 1,020 members');
    expect(membersCount(0, 50, 1)).toBe('Showing 1 of 1 member');
    expect(membersCount(50, 50, 51)).toBe('Showing 51 of 51 members');
    expect(membersCount(0, 50, 0)).toBe('');
    expect(membersCount(50, 50, 10)).toBe('');
  });
});
