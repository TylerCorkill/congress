import { describe, expect, test } from '@jest/globals';
import { citation, congressGovSearch, describe as describeReading, directHref, hrefOf, parseQuery, type Reading, type SearchContext } from './search';

const ctx: SearchContext = { congress: 119, current: 119, year: 2025 };
const ctxEven: SearchContext = { congress: 119, current: 119, year: 2026 };
const ctxPast: SearchContext = { congress: 117, current: 119, year: 2025 };

describe('parseQuery: empty and names', () => {
  test.each([
    ['', []],
    ['   ', []],
    ['!!', []],
    ['ab', []],
    ['a1', []],
  ])('%j gives nothing', (q, out) => {
    expect(parseQuery(q, ctx)).toEqual(out);
  });
  test('member names', () => {
    expect(parseQuery('  Elizabeth   Warren ', ctx)).toEqual([{ kind: 'member', name: 'Elizabeth Warren' }]);
    expect(parseQuery("O'Rourke, Beto", ctx)).toEqual([{ kind: 'member', name: "O'Rourke, Beto" }]);
  });
});

describe('parseQuery: states', () => {
  test.each([
    ['OR', 'OR', 'Oregon'],
    ['or', 'OR', 'Oregon'],
    ['New Hampshire', 'NH', 'New Hampshire'],
  ])('%s', (q, code, name) => {
    expect(parseQuery(q, ctx)).toEqual([{ kind: 'state', code, name }]);
  });
  test('an unknown two-letter code is not a state (or a name)', () => {
    expect(parseQuery('zz', ctx)).toEqual([]);
  });
});

describe('parseQuery: bills and amendments', () => {
  test.each([
    ['H.R. 3684', { kind: 'bill', type: 'hr', number: 3684, congress: undefined }],
    ['hr3684', { kind: 'bill', type: 'hr', number: 3684, congress: undefined }],
    ['117 hr 3684', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['117th Congress hr 3684', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['hr 3684 117', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['S.J.Res. 5', { kind: 'bill', type: 'sjres', number: 5, congress: undefined }],
    ['H. J. Res. 5', { kind: 'bill', type: 'hjres', number: 5, congress: undefined }],
    ['S.Amdt. 2137', { kind: 'amendment', type: 'samdt', number: 2137, congress: undefined }],
    ['117 samdt 2137', { kind: 'amendment', type: 'samdt', number: 2137, congress: 117 }],
    ['sup 4', { kind: 'amendment', type: 'suamdt', number: 4, congress: undefined }],
  ])('%s', (q, reading) => {
    expect(parseQuery(q, ctx)).toEqual([reading]);
  });
  test('a Congress out of range reads as nothing', () => {
    expect(parseQuery('999 hr 5', ctx)).toEqual([]);
    expect(parseQuery('0 hr 5', ctx)).toEqual([]);
  });
  test('unknown words, or the wrong token layout, are not bills', () => {
    expect(parseQuery('zz 5', ctx)).toEqual([]);
    expect(parseQuery('hr 5 6 7', ctx)).toEqual([]);
    expect(parseQuery('1 2 hr', ctx)).toEqual([]);
    expect(parseQuery('hr', ctx)).toEqual([]);
  });
});

describe('parseQuery: treaties', () => {
  test.each([
    ['Treaty Doc. 117-1', { kind: 'treaty', congress: 117, number: 1, suffix: undefined }],
    ['treaty 117-1A', { kind: 'treaty', congress: 117, number: 1, suffix: 'A' }],
    ['td no. 116 - 3', { kind: 'treaty', congress: 116, number: 3, suffix: undefined }],
  ])('%s', (q, reading) => {
    expect(parseQuery(q, ctx)).toEqual([reading]);
  });
  test('an invalid Congress falls through', () => {
    expect(parseQuery('treaty 500-1', ctx)).toEqual([]);
  });
});

describe('parseQuery: nominations', () => {
  test.each([
    ['PN1272-5', { kind: 'nomination', congress: 119, number: '1272-5', given: false }],
    ['118 PN 1272', { kind: 'nomination', congress: 118, number: '1272', given: true }],
    ['PN 1272 (117)', { kind: 'nomination', congress: 117, number: '1272', given: true }],
  ])('%s', (q, reading) => {
    expect(parseQuery(q, ctx)).toEqual([reading]);
  });
  test('an invalid Congress falls through', () => {
    expect(parseQuery('500 pn 1', ctx)).toEqual([]);
  });
});

describe('parseQuery: roll calls', () => {
  const vote = (chamber: 'House' | 'Senate', session: number, roll: number, given: boolean, congress = 119): Reading => ({ kind: 'vote', chamber, congress, session, roll, given });
  test('plain roll or vote: both chambers, current session by year', () => {
    expect(parseQuery('roll 369', ctx)).toEqual([vote('House', 1, 369, false), vote('Senate', 1, 369, false)]);
    expect(parseQuery('vote 5', ctxEven)).toEqual([vote('House', 2, 5, false), vote('Senate', 2, 5, false)]);
    // January 1 to 3, 2027: still the 119th's second session.
    expect(parseQuery('vote 5', { ...ctxEven, year: 2027 })).toEqual([vote('House', 2, 5, false), vote('Senate', 2, 5, false)]);
    expect(parseQuery('roll call no. 12', ctx)).toHaveLength(2);
  });
  test('chamber-specific wording', () => {
    expect(parseQuery('Senate vote 314', ctx)).toEqual([vote('Senate', 1, 314, false)]);
    expect(parseQuery('house roll 12', ctx)).toEqual([vote('House', 1, 12, false)]);
    expect(parseQuery('record vote 88', ctx)).toEqual([vote('Senate', 1, 88, false)]);
  });
  test('a past Congress covers both sessions unless one is named', () => {
    expect(parseQuery('117 roll 5', ctx)).toEqual([vote('House', 1, 5, false, 117), vote('House', 2, 5, false, 117), vote('Senate', 1, 5, false, 117), vote('Senate', 2, 5, false, 117)]);
    expect(parseQuery('117 senate vote 314 session 1', ctx)).toEqual([vote('Senate', 1, 314, true, 117)]);
    expect(parseQuery('senate vote 3 sess. 2 (116)', ctx)).toEqual([vote('Senate', 2, 3, true, 116)]);
  });
  test('an invalid Congress falls through', () => {
    expect(parseQuery('500 roll 5', ctx)).toEqual([]);
  });
});

describe('parseQuery: urls', () => {
  test.each([
    ['https://www.congress.gov/bill/117th-congress/house-bill/3684', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['congress.gov/amendment/117th-congress/senate-amendment/12', { kind: 'amendment', type: 'samdt', number: 12, congress: 117 }],
    ['https://www.congress.gov/nomination/117th-congress/1272-5', { kind: 'nomination', congress: 117, number: '1272-5', given: true }],
    ['https://www.congress.gov/treaty-document/117th-congress/1', { kind: 'treaty', congress: 117, number: 1 }],
    ['https://www.congress.gov/member/elizabeth-warren/W000817', { kind: 'link', href: '/member/W000817', text: 'Member W000817' }],
    ['https://api.congress.gov/v3/bill/117/hr/3684?format=json', { kind: 'link', href: '/bill/117/hr/3684', text: 'bill/117/hr/3684' }],
    ['https://api.congress.gov/v3/zzz/1', { kind: 'external', href: 'https://api.congress.gov/v3/zzz/1' }],
    ['https://www.senate.gov/legislative/LIS/roll_call_votes/vote1171/vote_117_1_00314.htm', { kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 314, given: true }],
    ['https://clerk.house.gov/Votes/2021369', { kind: 'vote', chamber: 'House', congress: 117, session: 1, roll: 369, given: true }],
    ['https://clerk.house.gov/Votes/2022369', { kind: 'vote', chamber: 'House', congress: 117, session: 2, roll: 369, given: true }],
  ])('%s', (q, reading) => {
    expect(parseQuery(q, ctx)).toEqual([reading]);
  });
  test.each([
    'https://www.congress.gov/bill/117th-congress/unknown-bill/5',
    'https://www.congress.gov/bill/999th-congress/house-bill/5',
    'https://www.congress.gov/nomination/117th-congress/abc',
    'https://www.congress.gov/nomination/117th-congress',
    'https://www.congress.gov/treaty-document/117th-congress',
    'https://www.congress.gov/treaty-document/117th-congress/x',
    'https://www.congress.gov/member/nobody',
    'https://www.congress.gov/about',
    'https://www.senate.gov/about/index.htm',
    'https://www.senate.gov/legislative/LIS/roll_call_votes/vote5001/vote_500_1_00314.htm',
    'https://clerk.house.gov/Votes/9999369',
    'https://clerk.house.gov/about',
  ])('a url with no record is external: %s', (q) => {
    expect(parseQuery(q, ctx)).toEqual([{ kind: 'external', href: new URL(/^https?:/.test(q) ? q : `https://${q}`).href }]);
  });
  test('house.gov hosts not handled give nothing', () => {
    expect(parseQuery('https://www.house.gov/members/', ctx)).toEqual([]);
  });
});

describe('describe and citation', () => {
  const cases: [Reading, string, string][] = [
    [{ kind: 'bill', type: 'hr', number: 5 }, 'House bill 5', 'H.R. 5'],
    [{ kind: 'bill', type: 'sjres', number: 5, congress: 117 }, 'Senate joint resolution 5 in the 117th Congress', 'S.J.Res. 5'],
    [{ kind: 'amendment', type: 'suamdt', number: 2 }, 'Senate unprinted amendment 2', 'S.Up.Amdt. 2'],
    [{ kind: 'amendment', type: 'hamdt', number: 2, congress: 101 }, 'House amendment 2 in the 101st Congress', 'H.Amdt. 2'],
    [{ kind: 'nomination', number: '12-3', congress: 112, given: false }, 'nomination PN12-3 in the 112th Congress', 'PN12-3'],
    [{ kind: 'treaty', congress: 117, number: 1, suffix: 'A' }, 'Treaty Document 117-1A', 'Treaty Doc. 117-1A'],
    [{ kind: 'treaty', congress: 117, number: 1 }, 'Treaty Document 117-1', 'Treaty Doc. 117-1'],
    [{ kind: 'vote', chamber: 'Senate', roll: 314, congress: 117, session: 2, given: true }, 'Senate roll call 314 (117th Congress, 2nd session)', 'Senate roll call 314'],
    [{ kind: 'link', href: '/x', text: 'bill/1' }, 'a link to bill/1', 'a link to bill/1'],
    [{ kind: 'external', href: 'https://x' }, 'a link this app has no page for', 'a link this app has no page for'],
    [{ kind: 'state', code: 'OR', name: 'Oregon' }, 'members from Oregon', 'members from Oregon'],
    [{ kind: 'member', name: 'x' }, "a member's name", "a member's name"],
  ];
  test.each(cases)('%j', (r, d, c) => {
    expect(describeReading(r)).toBe(d);
    expect(citation(r)).toBe(c);
  });
});

describe('hrefOf and directHref', () => {
  const bill: Reading = { kind: 'bill', type: 'hr', number: 5 };
  test('hrefOf', () => {
    expect(hrefOf(bill, 118)).toBe('/bill/118/hr/5');
    expect(hrefOf({ ...bill, congress: 117 } as Reading, 118)).toBe('/bill/117/hr/5');
    expect(hrefOf({ kind: 'amendment', type: 'samdt', number: 3 }, 118)).toBe('/amendment/118/samdt/3');
    expect(hrefOf({ kind: 'nomination', congress: 119, number: '1-2', given: false })).toBe('/nomination/119/1-2');
    expect(hrefOf({ kind: 'treaty', congress: 117, number: 1 })).toBe('/treaty/117/1');
    expect(hrefOf({ kind: 'treaty', congress: 117, number: 1, suffix: 'A' })).toBe('/treaty/117/1/A');
    expect(hrefOf({ kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 4, given: true })).toBe('/vote/senate/117/1/4');
    expect(hrefOf({ kind: 'vote', chamber: 'House', congress: 117, session: 1, roll: 4, given: true })).toBe('/house-vote/117/1/4');
    expect(hrefOf({ kind: 'link', href: '/x', text: '' })).toBe('/x');
    expect(hrefOf({ kind: 'state', code: 'OR', name: 'Oregon' })).toBe('/members?state=OR');
    expect(hrefOf({ kind: 'member', name: 'x' })).toBeNull();
    expect(hrefOf({ kind: 'external', href: 'x' })).toBeNull();
  });
  test('a House vote before the 115th is listed with the Clerk\u2019s address, not opened', () => {
    const old: Reading = { kind: 'vote', chamber: 'House', congress: 114, session: 2, roll: 564, given: true };
    expect(hrefOf(old)).toBe('https://clerk.house.gov/Votes/2016564');
    expect(directHref([old])).toBeNull();
    expect(directHref([{ ...old, chamber: 'Senate' }])).toBe('/vote/senate/114/2/564');
  });

  test('directHref only for one reading that names one record', () => {

    expect(directHref([])).toBeNull();
    expect(directHref([bill, bill])).toBeNull();
    expect(directHref([bill])).toBeNull();
    expect(directHref([{ ...bill, congress: 117 } as Reading])).toBe('/bill/117/hr/5');
    expect(directHref([{ kind: 'amendment', type: 'samdt', number: 3, congress: 117 }])).toBe('/amendment/117/samdt/3');
    expect(directHref([{ kind: 'nomination', congress: 119, number: '1', given: false }])).toBeNull();
    expect(directHref([{ kind: 'nomination', congress: 119, number: '1', given: true }])).toBe('/nomination/119/1');
    expect(directHref([{ kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 4, given: false }])).toBeNull();
    expect(directHref([{ kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 4, given: true }])).toBe('/vote/senate/117/1/4');
    expect(directHref([{ kind: 'treaty', congress: 117, number: 1 }])).toBe('/treaty/117/1');
    expect(directHref([{ kind: 'link', href: '/m', text: '' }])).toBe('/m');
    expect(directHref([{ kind: 'state', code: 'OR', name: 'Oregon' }])).toBeNull();
  });
});

test('congressGovSearch encodes the query as JSON', () => {
  expect(congressGovSearch('a b')).toBe(`https://www.congress.gov/search?q=${encodeURIComponent('{"search":"a b"}')}`);
});

test('unqualified numbers are read in the context Congress', () => {
  expect(parseQuery('pn 5', ctxPast)).toEqual([{ kind: 'nomination', congress: 117, number: '5', given: false }]);
  expect(parseQuery('roll 5', ctxPast)).toHaveLength(4);
});
