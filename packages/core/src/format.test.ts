import { afterEach, describe, expect, jest, test } from '@jest/globals';
import {
  AMDT_LABEL, BILL_TYPES, DAY_MS, PARTY_NAME, STATES, TYPE_LABEL, TYPE_NAME, amdtLabel, clip, congressesSince, congressFirstYear, congressStart, currentCongress, dateTime,
  day, daysBetween, displayName, fmtDate, fmtDay, fmtMonthDay, isBillChamber, isBillType, join, label, lc, legLabel, listDate, longDay, median, ordinal, partyKey,
  plural, safeUrl, stateCode, stripTags, toT, todayIso, typeInChamber, uniqBy, titleCase
} from './format';

afterEach(() => {
  jest.useRealTimers();
});

describe('currentCongress', () => {
  test.each([
    ['2026-01-01T12:00:00Z', 119],
    ['2026-01-04T12:00:00Z', 119],
    ['2026-12-31T23:59:59Z', 119],
    ['2027-01-01T00:00:00Z', 119],
    ['2027-01-03T16:59:59Z', 119], // 11:59:59 Eastern
    ['2027-01-03T17:00:00Z', 120], // noon Eastern
    ['2027-01-04T12:00:00Z', 120],
    ['2027-12-31T12:00:00Z', 120],
    ['2028-01-01T12:00:00Z', 120],
  ])('%s is in the %ith Congress', (iso, c) => {
    expect(currentCongress(Date.parse(iso))).toBe(c);
  });
  test('reads the clock on each call, so a running server moves on by itself', () => {
    jest.useFakeTimers({ now: new Date('2027-01-03T16:59:59Z') });
    expect([currentCongress(), congressesSince(118)]).toEqual([119, [119, 118]]);
    jest.setSystemTime(new Date('2027-01-03T17:00:00Z'));
    expect([currentCongress(), congressesSince(118)]).toEqual([120, [120, 119, 118]]);
  });
});

describe('bill types', () => {
  test('constants line up', () => {
    expect(BILL_TYPES.every((t) => TYPE_LABEL[t] && TYPE_NAME[t])).toBe(true);
    expect(AMDT_LABEL.samdt).toBe('S.Amdt.');
    expect(PARTY_NAME.D).toBe('Democrats');
  });
  test('isBillType / isBillChamber', () => {
    expect(isBillType('hr')).toBe(true);
    expect(isBillType('HR')).toBe(false);
    expect(isBillChamber('house')).toBe(true);
    expect(isBillChamber('senate')).toBe(true);
    expect(isBillChamber('joint')).toBe(false);
  });
  test.each([
    ['hr', 'house', 'hr'], ['hres', 'house', 'hres'], ['s', 'house', 'hr'], ['sjres', 'house', 'hjres'], ['sconres', 'house', 'hconres'],
    ['hr', 'senate', 's'], ['s', 'senate', 's'], ['hjres', 'senate', 'sjres'], ['hres', 'senate', 'sres'],
    ['', 'house', 'hr'], ['all', 'senate', 's'], ['law', 'house', 'hr'],
  ] as const)('typeInChamber(%s, %s) = %s', (type, chamber, out) => {
    expect(typeInChamber(type, chamber)).toBe(out);
  });
});

test('stateCode', () => {
  expect(stateCode('Oregon')).toBe('OR');
  expect(stateCode('Virgin Islands')).toBe('VI');
  expect(stateCode('U.S. Virgin Islands')).toBe('VI');
  expect(stateCode('Nowhere')).toBe('');
  expect(stateCode()).toBe('');
  expect(Object.keys(STATES)).toHaveLength(56);
});

test('congressFirstYear / congressStart', () => {
  expect(congressFirstYear(1)).toBe(1789);
  expect(congressFirstYear(119)).toBe(2025);
  expect(congressStart(119)).toBe(Date.UTC(2025, 0, 3));
});

describe('labels', () => {
  test('lc', () => {
    expect(lc('HR')).toBe('hr');
    expect(lc(undefined)).toBe('');
    expect(lc(null)).toBe('');
  });
  test('label', () => {
    expect(label('HR', 12)).toBe('H.R. 12');
    expect(label('xyz', 1)).toBe('XYZ 1');
    expect(label(undefined, undefined)).toBe(' ');
  });
  test('amdtLabel', () => {
    expect(amdtLabel('SAMDT', 5)).toBe('S.Amdt. 5');
    expect(amdtLabel('zz', 5)).toBe('ZZ 5');
    expect(amdtLabel(undefined, undefined)).toBe(' ');
  });
  test('legLabel picks bill or amendment wording', () => {
    expect(legLabel('hamdt', 3)).toBe('H.Amdt. 3');
    expect(legLabel('hr', 3)).toBe('H.R. 3');
  });
});

describe('ordinal', () => {
  test.each([[1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'], [21, '21st'], [101, '101st'], [111, '111th'], [119, '119th'], [0, '0th']])('%i', (n, s) => {
    expect(ordinal(n)).toBe(s);
  });
});

test.each([['D', 'D'], ['Democratic', 'D'], ['r', 'R'], ['Republican', 'R'], ['I', 'I'], ['ID', 'I'], ['', 'I'], [undefined, 'I'], [null, 'I']])('partyKey(%s)', (p, k) => {
  expect(partyKey(p)).toBe(k);
});

test.each([
  ['Wyden, Ron', 'Ron Wyden'], ['Smith, John A., Jr.', 'John A., Jr. Smith'], ['Cher', 'Cher'], ['', ''], [undefined, ''],
])('displayName(%s)', (n, out) => {
  expect(displayName(n)).toBe(out);
});

test('plural and join', () => {
  expect(plural(1, 'bill')).toBe('1 bill');
  expect(plural(2, 'bill')).toBe('2 bills');
  expect(plural(1234, 'bill')).toBe('1,234 bills');
  expect(join('a', '', null, undefined, 0, 'b')).toBe('a · b');
});

describe('dates', () => {
  test('fmtDate', () => {
    expect(fmtDate('2025-01-03')).toBe('Jan 3, 2025');
    expect(fmtDate('2025-01-03T15:00:00Z')).toBe('Jan 3, 2025');
    expect(fmtDate('not a date')).toBe('not a date');
    expect(fmtDate('')).toBe('');
    expect(fmtDate(null)).toBe('');
    expect(fmtDate()).toBe('');
  });
  test('day', () => {
    expect(day('2025-01-03T00:00:00-05:00')).toBe('Jan 3, 2025');
    expect(day(null)).toBe('');
  });
  test('longDay', () => {
    expect(longDay('2025-01-03T00:00:00-05:00')).toBe('Friday, January 3, 2025');
    expect(longDay(undefined)).toBe('');
  });
  test('dateTime is shown in Eastern time', () => {
    expect(dateTime('2025-01-03T15:30:00Z')).toBe('Jan 3, 2025, 10:30 AM ET');
    expect(dateTime('garbage')).toBe('');
    expect(dateTime(null)).toBe('');
    expect(dateTime(undefined)).toBe('');
  });
  test('toT, fmtDay, fmtMonthDay, daysBetween', () => {
    expect(toT('2025-01-03T12:00:00')).toBe(Date.UTC(2025, 0, 3));
    expect(fmtDay(Date.UTC(2025, 0, 3))).toBe('Jan 3, 2025');
    expect(fmtMonthDay(Date.UTC(2025, 0, 3))).toBe('Jan 3');
    expect(daysBetween('2025-01-03', '2025-01-13')).toBe(10);
    expect(DAY_MS).toBe(86400000);
  });
  test('todayIso is the Eastern calendar day', () => {
    jest.useFakeTimers({ now: new Date('2025-06-01T02:00:00Z') });
    expect(todayIso()).toBe('2025-05-31');
    jest.setSystemTime(new Date('2025-06-01T12:00:00Z'));
    expect(todayIso()).toBe('2025-06-01');
  });
});

describe('text helpers', () => {
  test('clip', () => {
    expect(clip('  a   b\n c ')).toBe('a b c');
    expect(clip('hello brave new world', 12)).toBe('hello…');
    expect(clip('abcdefghijkl', 5)).toBe('abcd…');
    expect(clip(undefined)).toBe('');
    expect(clip('x'.repeat(300)).length).toBe(240);
  });
  test('stripTags', () => {
    expect(stripTags('<p>a<b>b</b></p>')).toBe(' a b  ');
    expect(stripTags(null)).toBe('');
  });
  test('safeUrl', () => {
    expect(safeUrl('https://x.gov/a')).toBe('https://x.gov/a');
    expect(safeUrl('HTTP://x')).toBe('HTTP://x');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
  });
  test('uniqBy keeps the first of each key', () => {
    expect(uniqBy([{ k: 1, v: 'a' }, { k: 2, v: 'b' }, { k: 1, v: 'c' }], (x) => x.k)).toEqual([{ k: 1, v: 'a' }, { k: 2, v: 'b' }]);
  });
});

test('median', () => {
  expect(median([])).toBeNull();
  expect(median([3])).toBe(3);
  expect(median([5, 1, 3])).toBe(3);
  expect(median([1, 2, 4, 9])).toBe(3);
  expect(median([1, 2])).toBe(2);
});

test('listDate leaves out the year only in the current calendar year in Washington', () => {
  const now = Date.parse('2027-01-01T03:00:00Z'); // still 2026 in Washington
  expect(listDate('2026-12-11', now)).toBe('Dec 11');
  expect(listDate('2025-12-11', now)).toBe('Dec 11, 2025');
  expect(listDate('2026-03-04T12:00:00Z', now)).toBe('Mar 4');
  expect(listDate('', now)).toBe('');
  expect(listDate(undefined, now)).toBe('');
  expect(listDate('soon', now)).toBe('');
});

describe('titleCase', () => {
  // Titles of reports and prints, in the capitals the source gives them.
  test.each([
    [
      'PROVIDING FOR CONSIDERATION OF THE BILL (H.R. 11270) TO PROVIDE FOR THE REFORM AND CONTINUATION OF AGRICULTURAL AND OTHER PROGRAMS OF THE DEPARTMENT OF AGRICULTURE THROUGH FISCAL YEAR 2031, AND FOR OTHER PURPOSES.',
      'Providing for Consideration of the Bill (H.R. 11270) to Provide for the Reform and Continuation of Agricultural and Other Programs of the Department of Agriculture Through Fiscal Year 2031, and for Other Purposes.',
    ],
    ['NATIONAL DEFENSE AUTHORIZATION ACT FOR FISCAL YEAR 2026', 'National Defense Authorization Act for Fiscal Year 2026'],
    ['FULL COMMITTEE BUSINESS MEETING MARK-UP OF SEVERAL BILLS', 'Full Committee Business Meeting Mark-Up of Several Bills'],
    ['TEXT OF H.R. 7008, THE STOP INSIDER TRADING ACT', 'Text of H.R. 7008, the Stop Insider Trading Act'],
    ['RULES OF THE COMMITTEE ON FOREIGN RELATIONS UNITED STATES SENATE', 'Rules of the Committee on Foreign Relations United States Senate'],
    ['REPORT OF THE 115TH CONGRESS, 1ST SESSION: THE U.S.-CHINA COMMISSION', 'Report of the 115th Congress, 1st Session: The U.S.-China Commission'],
    ['H.J.RES. 7, H.CON.RES.12 AND S. 1 (SEC. 5, PART II)', 'H.J.Res. 7, H.Con.Res.12 and S. 1 (Sec. 5, Part II)'],
    ["THE FBI'S USE OF AI AT NASA—AN UPDATE ON THE STATE-OF-THE-ART", "The FBI's Use of AI at NASA—An Update on the State-of-the-Art"],
    ["O'BRIEN AND THE MEMBERS' 5G, F-35 AND 1990S PLANS FOR", "O'Brien and the Members' 5G, F-35 and 1990s Plans For"],
  ])('%s', (from, to) => {
    expect(titleCase(from)).toBe(to);
  });

  test('a title with any lowercase letter is left alone', () => {
    expect(titleCase('Organizational Meeting of THE COMMITTEE')).toBe('Organizational Meeting of THE COMMITTEE');
    expect(titleCase('')).toBe('');
    expect(titleCase(' — ')).toBe(' — ');
  });
});
