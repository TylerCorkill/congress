import { describe as group, expect, it } from 'vitest';
import { citation, congressGovSearch, describe, directHref, hrefOf, parseQuery, type Reading, type SearchContext } from './search';

// Searching in the 119th (current) Congress, in 2025 (its first session).
const ctx: SearchContext = { congress: 119, current: 119, year: 2025 };
const q = (s: string, c: SearchContext = ctx) => parseQuery(s, c);

group('parseQuery: bills and amendments', () => {
  it.each([
    ['H.R. 3684', { kind: 'bill', type: 'hr', number: 3684, congress: undefined }],
    ['hr3684', { kind: 'bill', type: 'hr', number: 3684, congress: undefined }],
    ['117 hr 3684', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['hr 3684 117th Congress', { kind: 'bill', type: 'hr', number: 3684, congress: 117 }],
    ['S.J.Res. 5', { kind: 'bill', type: 'sjres', number: 5, congress: undefined }],
    ['H. Con. Res. 9', { kind: 'bill', type: 'hconres', number: 9, congress: undefined }],
    ['S.Amdt. 2137', { kind: 'amendment', type: 'samdt', number: 2137, congress: undefined }],
    ['117 samdt 2137', { kind: 'amendment', type: 'samdt', number: 2137, congress: 117 }],
    ['sup 12', { kind: 'amendment', type: 'suamdt', number: 12, congress: undefined }],
  ])('reads %j', (s, reading) => {
    expect(q(s)).toEqual([reading]);
  });

  it('rejects a Congress that has not happened', () => {
    expect(q('200 hr 1')).toEqual([]);
  });
});

group('parseQuery: nominations, treaties, votes', () => {
  it('reads nominations', () => {
    expect(q('PN1272-5')).toEqual([{ kind: 'nomination', congress: 119, number: '1272-5', given: false }]);
    expect(q('118 PN 1272')).toEqual([{ kind: 'nomination', congress: 118, number: '1272', given: true }]);
    expect(q('PN 1272 (118)')).toEqual([{ kind: 'nomination', congress: 118, number: '1272', given: true }]);
  });

  it('falls through when a nomination names a future Congress', () => {
    // pn200 isn't a nomination in the 200th Congress, nor a bill or a name: nothing.
    expect(q('200 PN 5')).toEqual([]);
  });

  it('reads treaties', () => {
    expect(q('Treaty Doc. 117-1')).toEqual([{ kind: 'treaty', congress: 117, number: 1, suffix: undefined }]);
    expect(q('treaty 117-1a')).toEqual([{ kind: 'treaty', congress: 117, number: 1, suffix: 'A' }]);
    expect(q('td 300-1')).toEqual([]);
  });

  it('reads roll calls in each chamber and session', () => {
    expect(q('Roll 369')).toEqual([
      { kind: 'vote', chamber: 'House', congress: 119, session: 1, roll: 369, given: false },
      { kind: 'vote', chamber: 'Senate', congress: 119, session: 1, roll: 369, given: false },
    ]);
    expect(q('Senate vote 314', { ...ctx, year: 2026 })).toEqual([{ kind: 'vote', chamber: 'Senate', congress: 119, session: 2, roll: 314, given: false }]);
    expect(q('record vote 88')).toEqual([{ kind: 'vote', chamber: 'Senate', congress: 119, session: 1, roll: 88, given: false }]);
    expect(q('house vote 5')).toEqual([{ kind: 'vote', chamber: 'House', congress: 119, session: 1, roll: 5, given: false }]);
    expect(q('vote 5')).toHaveLength(2);
    // A past Congress without a session: both sessions, so not "given".
    expect(q('117 house roll 12')).toEqual([
      { kind: 'vote', chamber: 'House', congress: 117, session: 1, roll: 12, given: false },
      { kind: 'vote', chamber: 'House', congress: 117, session: 2, roll: 12, given: false },
    ]);
    expect(q('117 senate vote 314 session 1')).toEqual([{ kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 314, given: true }]);
    expect(q('200 roll 1')).toEqual([]);
  });
});

group('parseQuery: URLs', () => {
  it('reads congress.gov pages', () => {
    expect(q('https://www.congress.gov/bill/117th-congress/house-bill/3684')).toEqual([{ kind: 'bill', type: 'hr', number: 3684, congress: 117 }]);
    expect(q('congress.gov/amendment/117th-congress/senate-amendment/2137')).toEqual([{ kind: 'amendment', type: 'samdt', number: 2137, congress: 117 }]);
    expect(q('https://www.congress.gov/nomination/118th-congress/1272-5')).toEqual([{ kind: 'nomination', congress: 118, number: '1272-5', given: true }]);
    expect(q('https://www.congress.gov/treaty-document/117th-congress/1')).toEqual([{ kind: 'treaty', congress: 117, number: 1 }]);
    expect(q('https://www.congress.gov/member/elizabeth-warren/W000817')).toEqual([{ kind: 'link', href: '/member/W000817', text: 'Member W000817' }]);
    expect(q('https://www.congress.gov/member/elizabeth-warren')).toEqual([{ kind: 'external', href: 'https://www.congress.gov/member/elizabeth-warren' }]);
    expect(q('https://www.congress.gov/bill/117th-congress/house-bill/x')).toEqual([{ kind: 'external', href: 'https://www.congress.gov/bill/117th-congress/house-bill/x' }]);
  });

  it('reads api.congress.gov links', () => {
    expect(q('https://api.congress.gov/v3/bill/118/hr/2882')).toEqual([{ kind: 'link', href: '/bill/118/hr/2882', text: 'bill/118/hr/2882' }]);
    expect(q('https://api.congress.gov/v3/law/118')).toEqual([{ kind: 'external', href: 'https://api.congress.gov/v3/law/118' }]);
  });

  it('reads senate.gov and clerk.house.gov roll calls', () => {
    expect(q('https://www.senate.gov/legislative/LIS/roll_call_votes/vote1171/vote_117_1_00314.htm')).toEqual([
      { kind: 'vote', chamber: 'Senate', congress: 117, session: 1, roll: 314, given: true },
    ]);
    expect(q('https://clerk.house.gov/Votes/2021369')).toEqual([{ kind: 'vote', chamber: 'House', congress: 117, session: 1, roll: 369, given: true }]);
    expect(q('https://clerk.house.gov/Votes/2022369')).toEqual([{ kind: 'vote', chamber: 'House', congress: 117, session: 2, roll: 369, given: true }]);
    expect(q('https://clerk.house.gov/Votes/2099369')).toEqual([{ kind: 'external', href: 'https://clerk.house.gov/Votes/2099369' }]);
  });

  it('ignores other hosts and bad URLs', () => {
    expect(q('https://evil.house.gov/x')).toEqual([]);
    expect(q('https://congress.gov:99999/bill')).toEqual([]);
  });
});

group('parseQuery: states and names', () => {
  it('reads states by code or name', () => {
    expect(q('OR')).toEqual([{ kind: 'state', code: 'OR', name: 'Oregon' }]);
    expect(q('new  york')).toEqual([{ kind: 'state', code: 'NY', name: 'New York' }]);
  });
  it('reads anything else name-like as a member', () => {
    expect(q('Warren')).toEqual([{ kind: 'member', name: 'Warren' }]);
    expect(q("O'Rourke, Beto")).toEqual([{ kind: 'member', name: "O'Rourke, Beto" }]);
  });
  it('reads nothing from noise', () => {
    expect(q('   ')).toEqual([]);
    expect(q('ab')).toEqual([]);
    expect(q('12345')).toEqual([]);
    expect(q('ZZ')).toEqual([]);
  });
});

const R = {
  bill: { kind: 'bill', type: 'hr', number: 1, congress: 118 },
  billNoC: { kind: 'bill', type: 'sres', number: 2 },
  amdt: { kind: 'amendment', type: 'suamdt', number: 3, congress: 117 },
  amdtNoC: { kind: 'amendment', type: 'hamdt', number: 3 },
  nom: { kind: 'nomination', number: '1272-5', congress: 118, given: true },
  nomGuess: { kind: 'nomination', number: '1', congress: 119, given: false },
  treaty: { kind: 'treaty', congress: 117, number: 1, suffix: 'A' },
  treatyPlain: { kind: 'treaty', congress: 117, number: 2 },
  vote: { kind: 'vote', chamber: 'Senate', roll: 5, congress: 118, session: 2, given: true },
  voteGuess: { kind: 'vote', chamber: 'House', roll: 5, congress: 119, session: 1, given: false },
  link: { kind: 'link', href: '/member/X', text: 'Member X' },
  external: { kind: 'external', href: 'https://x.gov' },
  state: { kind: 'state', code: 'OR', name: 'Oregon' },
  member: { kind: 'member', name: 'Warren' },
} satisfies Record<string, Reading>;

group('describing and linking readings', () => {
  it('describes each kind', () => {
    expect(Object.values(R).map(describe)).toEqual([
      'House bill 1 in the 118th Congress',
      'Senate resolution 2',
      'Senate unprinted amendment 3 in the 117th Congress',
      'House amendment 3',
      'nomination PN1272-5 in the 118th Congress',
      'nomination PN1 in the 119th Congress',
      'Treaty Document 117-1A',
      'Treaty Document 117-2',
      'Senate roll call 5 (118th Congress, 2nd session)',
      'House roll call 5 (119th Congress, 1st session)',
      'a link to Member X',
      'a link this app has no page for',
      'members from Oregon',
      "a member's name",
    ]);
  });

  it('cites each kind', () => {
    expect(Object.values(R).map(citation)).toEqual([
      'H.R. 1', 'S.Res. 2', 'S.Up.Amdt. 3', 'H.Amdt. 3', 'PN1272-5', 'PN1', 'Treaty Doc. 117-1A', 'Treaty Doc. 117-2',
      'Senate roll call 5', 'House roll call 5', 'a link to Member X', 'a link this app has no page for', 'members from Oregon', "a member's name",
    ]);
  });

  it('links each kind', () => {
    expect(Object.values(R).map((r) => hrefOf(r, 119))).toEqual([
      '/bill/118/hr/1', '/bill/119/sres/2', '/amendment/117/suamdt/3', '/amendment/119/hamdt/3', '/nomination/118/1272-5', '/nomination/119/1',
      '/treaty/117/1/A', '/treaty/117/2', '/vote/senate/118/2/5', '/house-vote/119/1/5', '/member/X', null, '/members?state=OR', null,
    ]);
  });

  it('opens one fully named record directly', () => {
    expect(directHref([R.bill])).toBe('/bill/118/hr/1');
    expect(directHref([R.amdt])).toBe('/amendment/117/suamdt/3');
    expect(directHref([R.nom])).toBe('/nomination/118/1272-5');
    expect(directHref([R.vote])).toBe('/vote/senate/118/2/5');
    expect(directHref([R.treaty])).toBe('/treaty/117/1/A');
    expect(directHref([R.link])).toBe('/member/X');
    for (const r of [R.billNoC, R.amdtNoC, R.nomGuess, R.voteGuess, R.state, R.member, R.external]) expect(directHref([r])).toBeNull();
    expect(directHref([])).toBeNull();
    expect(directHref([R.bill, R.amdt])).toBeNull();
  });

  it('links a congress.gov search', () => {
    expect(congressGovSearch('a b')).toBe('https://www.congress.gov/search?q=%7B%22search%22%3A%22a%20b%22%7D');
  });
});
