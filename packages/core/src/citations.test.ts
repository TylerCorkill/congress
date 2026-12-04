import { describe, expect, it } from 'vitest';
import { citationHref, citationSegments } from './citations';

describe('citationSegments', () => {
  it('links every kind of bill and amendment citation', () => {
    const cases: [string, string][] = [
      ['H.R. 1234', '/bill/118/hr/1234'],
      ['H.R.1234', '/bill/118/hr/1234'],
      ['S. 5', '/bill/118/s/5'],
      ['H.J.Res. 7', '/bill/118/hjres/7'],
      ['S.J.Res. 8', '/bill/118/sjres/8'],
      ['H.Con.Res. 9', '/bill/118/hconres/9'],
      ['S. Con. Res. 10', '/bill/118/sconres/10'],
      ['H.Res. 11', '/bill/118/hres/11'],
      ['S.Res. 12', '/bill/118/sres/12'],
      ['H.Amdt. 13', '/amendment/118/hamdt/13'],
      ['S.Amdt. 2137', '/amendment/118/samdt/2137'],
    ];
    for (const [text, href] of cases) expect(citationSegments(text, 118)).toEqual([{ text, href }]);
  });

  it('splits text around citations', () => {
    expect(citationSegments('Motion to proceed to H.R. 2882 considered.', 118)).toEqual([
      { text: 'Motion to proceed to ' },
      { text: 'H.R. 2882', href: '/bill/118/hr/2882' },
      { text: ' considered.' },
    ]);
  });

  it('links roll calls with the session from the date', () => {
    expect(citationSegments('On passage Passed (Roll no. 369).', 118, '2023-07-14')).toEqual([
      { text: 'On passage Passed (' },
      { text: 'Roll no. 369', href: '/house-vote/118/1/369' },
      { text: ').' },
    ]);
    expect(citationSegments('Roll Call No. 12', 118, '2024-02-01')[0]).toEqual({ text: 'Roll Call No. 12', href: '/house-vote/118/2/12' });
    expect(citationSegments('Record Vote Number: 314.', 118, '2024-03-22')).toEqual([
      { text: 'Record Vote Number: 314', href: '/vote/senate/118/2/314' },
      { text: '.' },
    ]);
  });

  it('leaves roll calls as text without a date', () => {
    expect(citationSegments('Roll no. 369', 118)).toEqual([{ text: 'Roll no. 369' }]);
    expect(citationSegments('Record Vote No: 5', 118, null)).toEqual([{ text: 'Record Vote No: 5' }]);
  });

  it('ignores look-alikes', () => {
    expect(citationSegments('U.S. 5', 118)).toEqual([{ text: 'U.S. 5' }]);
    expect(citationSegments('S. 5-6', 118)).toEqual([{ text: 'S. 5-6' }]);
  });

  it('handles empty input', () => {
    expect(citationSegments(null, 118)).toEqual([]);
    expect(citationSegments(undefined, 118)).toEqual([]);
    expect(citationSegments('', 118)).toEqual([]);
  });
});

describe('citationHref', () => {
  it('returns null for an unknown type', () => {
    expect(citationHref('leg', 'X.Y.', '1', 118)).toBeNull();
  });
  it('builds Senate vote links', () => {
    expect(citationHref('senate', '', '5', 117, '2021-01-02')).toBe('/vote/senate/117/1/5');
  });
});
