import { describe, expect, it } from 'vitest';
import {
  AMDT_LABEL, CURRENT_CONGRESS, amdtLabel, clip, congressFirstYear, congressStart, dateTime, day, daysBetween, displayName, fmtDate, fmtDay,
  fmtMonthDay, isBillChamber, isBillType, join, label, lc, legLabel, longDay, median, ordinal, partyKey, plural, safeUrl, stateCode, stripTags,
  toT, todayIso, typeInChamber, uniqBy,
} from './format';

describe('format', () => {
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 118, 119].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th', '118th', '119th',
    ]);
  });

  it('reads party keys', () => {
    expect([partyKey('Democratic'), partyKey('republican'), partyKey('Independent'), partyKey(undefined)]).toEqual(['D', 'R', 'I', 'I']);
  });

  it('checks bill types and chambers', () => {
    expect(isBillType('hr')).toBe(true);
    expect(isBillType('hamdt')).toBe(false);
    expect(isBillChamber('house')).toBe(true);
    expect(isBillChamber('joint')).toBe(false);
  });

  it.each([
    ['hr', 'house', 'hr'], ['hr', 'senate', 's'],
    ['s', 'house', 'hr'], ['s', 'senate', 's'],
    ['hjres', 'senate', 'sjres'], ['sjres', 'house', 'hjres'],
    ['hconres', 'senate', 'sconres'], ['sconres', 'house', 'hconres'],
    ['hres', 'senate', 'sres'], ['sres', 'house', 'hres'],
    ['', 'house', 'hr'], ['law', 'senate', 's'], ['nope', 'house', 'hr'],
  ] as const)('typeInChamber(%s, %s) is %s', (type, chamber, out) => {
    expect(typeInChamber(type, chamber)).toBe(out);
  });

  it('labels bills and amendments', () => {
    expect(label('HR', 1)).toBe('H.R. 1');
    expect(label('xyz', 2)).toBe('XYZ 2');
    expect(label(undefined, undefined)).toBe(' ');
    expect(amdtLabel('samdt', 5)).toBe('S.Amdt. 5');
    expect(amdtLabel('zz', null)).toBe('ZZ ');
    expect(amdtLabel(null, 1)).toBe(' 1');
    expect(legLabel('suamdt', 3)).toBe(`${AMDT_LABEL.suamdt} 3`);
    expect(legLabel('sjres', 3)).toBe('S.J.Res. 3');
    expect(lc(null)).toBe('');
  });

  it('maps state names to codes', () => {
    expect(stateCode('Oregon')).toBe('OR');
    expect(stateCode('Atlantis')).toBe('');
    expect(stateCode()).toBe('');
  });

  it('counts Congresses', () => {
    expect(congressFirstYear(118)).toBe(2023);
    expect(congressFirstYear(1)).toBe(1789);
    expect(CURRENT_CONGRESS).toBe(Math.floor((new Date().getFullYear() - 1789) / 2) + 1);
    expect(new Date(congressStart(118)).toISOString()).toBe('2023-01-03T00:00:00.000Z');
  });

  it('formats names and text', () => {
    expect(displayName('DeFazio, Peter A.')).toBe('Peter A. DeFazio');
    expect(displayName('Smith, Jr., John')).toBe('Jr., John Smith');
    expect(displayName('Plain Name')).toBe('Plain Name');
    expect(displayName()).toBe('');
    expect(plural(1, 'bill')).toBe('1 bill');
    expect(plural(1200, 'bill')).toBe(`${(1200).toLocaleString()} bills`);
    expect(join('a', '', null, 'b', 0)).toBe('a · b');
    expect(clip('  a   b  ')).toBe('a b');
    expect(clip('one two three four', 10)).toBe('one two…');
    expect(clip(null)).toBe('');
    expect(stripTags('<p>Hi <b>there</b></p>')).toBe(' Hi  there  ');
    expect(stripTags(undefined)).toBe('');
    expect(safeUrl('https://x.gov')).toBe('https://x.gov');
    expect(safeUrl('HTTP://x.gov')).toBe('HTTP://x.gov');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
    expect(uniqBy([1, 2, 3, 4], (n) => n % 2)).toEqual([1, 2]);
  });

  it('formats dates', () => {
    const opts = { year: 'numeric', month: 'short', day: 'numeric' } as const;
    expect(fmtDate('2024-03-23')).toBe(new Date('2024-03-23T12:00:00').toLocaleDateString(undefined, opts));
    expect(fmtDate('2024-03-23T04:00:00Z')).toBe(new Date('2024-03-23T04:00:00Z').toLocaleDateString(undefined, opts));
    expect(fmtDate('not a date')).toBe('not a date');
    expect(fmtDate(null)).toBe('');
    expect(day('2024-03-23T04:00:00Z')).toBe(fmtDate('2024-03-23'));
    expect(day(null)).toBe('');
    expect(longDay('2024-03-23T00:00:00Z')).toContain('2024');
    expect(longDay(undefined)).toBe('');
    expect(dateTime('2024-03-23T16:30:00Z')).toMatch(/ ET$/);
    expect(dateTime('garbage')).toBe('');
    expect(dateTime(null)).toBe('');
  });

  it('does chart time math', () => {
    expect(toT('2024-01-02T11:00:00Z')).toBe(Date.UTC(2024, 0, 2));
    expect(daysBetween('2024-01-01', '2024-03-01')).toBe(60);
    expect(fmtDay(Date.UTC(2024, 0, 2))).toBe(new Date(Date.UTC(2024, 0, 2)).toLocaleDateString(undefined, { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }));
    expect(fmtMonthDay(Date.UTC(2024, 0, 2))).toBe(new Date(Date.UTC(2024, 0, 2)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }));
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(3);
  });
});
