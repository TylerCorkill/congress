import { describe, expect, test } from '@jest/globals';
import { citationHref, citationSegments } from './citations';

describe('citationHref', () => {
  test.each([
    ['H.R.', '1234', '/bill/119/hr/1234'],
    ['H. R.', '1', '/bill/119/hr/1'],
    ['S.', '5', '/bill/119/s/5'],
    ['S.J.Res.', '5', '/bill/119/sjres/5'],
    ['H.J.Res.', '5', '/bill/119/hjres/5'],
    ['H.Con.Res.', '5', '/bill/119/hconres/5'],
    ['S.Con.Res.', '5', '/bill/119/sconres/5'],
    ['H.Res.', '5', '/bill/119/hres/5'],
    ['S.Res.', '5', '/bill/119/sres/5'],
    ['H.Amdt.', '12', '/amendment/119/hamdt/12'],
    ['S.Amdt.', '12', '/amendment/119/samdt/12'],
    ['X.Y.', '1', null],
  ])('leg %s %s', (a, n, href) => {
    expect(citationHref('leg', a, n, 119)).toBe(href);
  });
  test('roll calls need a date; the session comes from it', () => {
    expect(citationHref('house', '', '369', 117)).toBeNull();
    expect(citationHref('house', '', '369', 117, null)).toBeNull();
    expect(citationHref('house', '', '369', 117, '2021-05-01')).toBe('/house-vote/117/1/369');
    expect(citationHref('senate', '', '314', 117, '2022-05-01')).toBe('/vote/senate/117/2/314');
  });
});

describe('citationSegments', () => {
  test('a House roll call before the 115th links to the Clerk; before 1990 it stays text', () => {
    expect(citationSegments('Passed (Roll no. 564).', 114, '2016-09-28')[1]).toEqual({ text: 'Roll no. 564', href: 'https://clerk.house.gov/Votes/2016564' });
    expect(citationSegments('Passed (Roll no. 3).', 101, '1989-03-01')).toEqual([{ text: 'Passed (Roll no. 3).' }]);
  });

  test('plain text is one segment', () => {
    expect(citationSegments('Referred to committee.', 119)).toEqual([{ text: 'Referred to committee.' }]);
    expect(citationSegments(null, 119)).toEqual([]);
    expect(citationSegments(undefined, 119)).toEqual([]);
    expect(citationSegments('', 119)).toEqual([]);
  });
  test('bills and amendments inside text', () => {
    expect(citationSegments('Message on Senate action: S.Amdt. 2137 to H.R. 1234 agreed.', 117)).toEqual([
      { text: 'Message on Senate action: ' },
      { text: 'S.Amdt. 2137', href: '/amendment/117/samdt/2137' },
      { text: ' to ' },
      { text: 'H.R. 1234', href: '/bill/117/hr/1234' },
      { text: ' agreed.' },
    ]);
  });
  test('adjacent citations leave no empty plain run', () => {
    expect(citationSegments('S. 5H.R. 6', 119).map((s) => s.text)).toEqual(['S. 5', 'H.R. 6']);
  });
  test('"U.S. 5" and "S. 5-6" stay text', () => {
    expect(citationSegments('U.S. 5', 119)).toEqual([{ text: 'U.S. 5' }]);
    expect(citationSegments('S. 5-6', 119)).toEqual([{ text: 'S. 5-6' }]);
  });
  test('roll calls link when a date is given, else stay text', () => {
    expect(citationSegments('Roll no. 369', 117, '2021-03-01')).toEqual([{ text: 'Roll no. 369', href: '/house-vote/117/1/369' }]);
    expect(citationSegments('Record Vote Number: 314', 117, '2022-03-01')).toEqual([{ text: 'Record Vote Number: 314', href: '/vote/senate/117/2/314' }]);
    expect(citationSegments('Roll Call No. 5', 117, '2021-03-01')[0].href).toBe('/house-vote/117/1/5');
    expect(citationSegments('Roll no. 369 and more', 117)).toEqual([{ text: 'Roll no. 369 and more' }]);
  });
});
