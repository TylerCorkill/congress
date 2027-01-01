import { describe, expect, test } from '@jest/globals';
import { houseVote355Members, voteMember } from '@congress/test-utils/fixtures/senate';
import { countLine, firstRows, isCandidateVote, matchesQuery, memberList, NO_MATCH, partyState, splitColumns, voteChoices, voteWord, type MemberListQuery } from './memberList';
import { crossedSet, type VoteMember } from './votes';

const member = (name: string, party: string, state: string, vote: VoteMember['vote'] = 'Yes', over: Partial<VoteMember> = {}) =>
  voteMember({ name, lastName: name.split(' ').slice(1).join(' ') || name, party, state, vote, ...over });

const nanette = member('Nanette Barragán', 'D', 'CA');
const cruz = member('Ted Cruz', 'R', 'TX');
const paul = member('Rand Paul', 'R', 'KY', 'No');
const cornyn = member('John Cornyn', 'R', 'TX');
const sanders = member('Bernie Sanders', 'I', 'VT', 'Present');
const ocasio = member('Alexandria Ocasio-Cortez', 'D', 'NY', 'Not Voting');
const obrien = member('Ann O’Brien', 'D', 'WV', 'No');
const members = [nanette, cruz, paul, cornyn, sanders, ocasio, obrien];

const list = (q: Partial<MemberListQuery> = {}, ms = members) => memberList(ms, { query: '', vote: 'all', group: 'none', ...q });
const names = (q: Partial<MemberListQuery> = {}, ms = members) => list(q, ms).groups.flatMap((g) => g.members.map((m) => m.name));
const headings = (q: Partial<MemberListQuery>, ms = members) => list(q, ms).groups.map((g) => `${g.heading} ${g.total}`);

describe('a state after the name', () => {
  // The Clerk writes "Bean (FL)"; the row already says "(R-FL)".
  const green = (state: string, party: string) => member(`Green (${state})`, party, state, 'Yes', { lastName: 'Green' });

  test('is left off, and two of a surname are still told apart', () => {
    expect(list({}, [green('TX', 'D'), green('TN', 'R')]).groups[0]!.members.map((m) => `${m.name} ${partyState(m)}`)).toEqual(['Green (R-TN)', 'Green (D-TX)']);
  });

  test('stays when it is not the member\u2019s own state', () => {
    expect(names({}, [member('Green (TX)', 'D', 'TN'), member('A. Smith (Jr)', 'D', '')])).toEqual(['Green (TX)', 'A. Smith (Jr)']);
  });
});

describe('matchesQuery', () => {
  test('a state code and its name give the same members', () => {
    expect(names({ query: 'TX' })).toEqual(names({ query: 'Texas' }));
    expect(names({ query: ' tx ' })).toEqual(['John Cornyn', 'Ted Cruz']);
  });

  test('up to two letters match only a state code or the start of a name', () => {
    expect(names({ query: 'ca' })).toEqual(['Nanette Barragán']);
    expect(names({ query: 'co' })).toEqual(['John Cornyn', 'Alexandria Ocasio-Cortez']);
    expect(names({ query: 'r' })).toEqual(['Rand Paul']);
    expect(names({ query: 'an' })).toEqual(['Ann O’Brien']);
  });

  test('longer queries match inside names and state names, ignoring accents', () => {
    expect(names({ query: 'Barragan' })).toEqual(['Nanette Barragán']);
    expect(names({ query: 'rragá' })).toEqual(['Nanette Barragán']);
    expect(names({ query: "o'bri" })).toEqual(['Ann O’Brien']);
    expect(names({ query: 'casio-cor' })).toEqual(['Alexandria Ocasio-Cortez']);
    expect(names({ query: 'virginia' })).toEqual(['Ann O’Brien']);
    expect(matchesQuery(member('No State', 'D', 'ZZ'), 'texas')).toBe(false);
    expect(matchesQuery(paul, '')).toBe(true);
  });
});

describe('words', () => {
  test('party and state, and the vote', () => {
    expect(partyState(nanette)).toBe('(D-CA)');
    expect(partyState(member('A B', 'Libertarian', ''))).toBe('(I)');
    expect(voteWord(ocasio)).toBe('Not voting');
    expect(voteWord({ ...ocasio, cast: 'Jeffries' })).toBe('Jeffries');
  });

  test('the choices count everyone, with Present only when there are any', () => {
    expect(voteChoices(houseVote355Members()).map(([, l]) => l)).toEqual(['All 431', 'Yes, 376', 'No, 43', 'Not voting, 12', 'Crossed party, 43']);
    expect(voteChoices(members).map(([id]) => id)).toEqual(['all', 'Yes', 'No', 'Not Voting', 'Present', 'crossed']);
  });

  test('the count line', () => {
    expect(countLine(60, { matched: 431, total: 431, narrowed: false })).toBe('Showing 60 of 431 members');
    expect(countLine(1, { matched: 1, total: 1, narrowed: false })).toBe('Showing 1 of 1 member');
    expect(countLine(60, { matched: 376, total: 431, narrowed: true })).toBe('Showing 60 of 376 members who match');
    expect(countLine(12, { matched: 12, total: 431, narrowed: true })).toBe('12 members match');
    expect(countLine(1, { matched: 1, total: 431, narrowed: true })).toBe('1 member matches');
    expect(countLine(0, { matched: 0, total: 431, narrowed: true })).toBe(NO_MATCH);
  });
});

describe('memberList', () => {
  test('everyone by last name, ungrouped', () => {
    const all = list();
    expect(all).toMatchObject({ matched: 7, total: 7, narrowed: false });
    expect(all.groups).toHaveLength(1);
    expect(all.groups[0]).toMatchObject({ key: '', heading: '', total: 7 });
    expect(names()[0]).toBe('Nanette Barragán');
  });

  test('a vote choice or a search narrows; blank text does not', () => {
    expect(names({ vote: 'No' })).toEqual(['Ann O’Brien', 'Rand Paul']);
    expect(list({ vote: 'No' }).narrowed).toBe(true);
    expect(list({ query: 'paul' }).narrowed).toBe(true);
    expect(list({ query: '  ' }).narrowed).toBe(false);
    expect(list({ query: 'zzz' })).toMatchObject({ groups: [], matched: 0 });
  });

  test('"crossed" is crossedSet', () => {
    expect(new Set(list({ vote: 'crossed' }).groups.flatMap((g) => g.members))).toEqual(crossedSet(members));
    expect(crossedSet(members).size).toBeGreaterThan(0);
  });

  test('states alphabetical', () => {
    expect(headings({ group: 'state' })).toEqual(['California 1', 'Kentucky 1', 'New York 1', 'Texas 2', 'Vermont 1', 'West Virginia 1']);
    expect(headings({ group: 'state' }, [member('A B', 'D', 'ZZ')])).toEqual(['ZZ 1']);
  });

  test('parties larger first, then by name', () => {
    expect(headings({ group: 'party' })).toEqual(['Democrats 3', 'Republicans 3', 'Independents 1']);
    expect(headings({ group: 'party' }, [nanette, cruz, paul])).toEqual(['Republicans 2', 'Democrats 1']);
  });

  test('votes as Yes, No, Present, Not voting', () => {
    expect(headings({ group: 'vote' })).toEqual(['Yes 3', 'No 2', 'Present 1', 'Not voting 1']);
  });

  test('a vote for candidates groups by candidate, larger first', () => {
    const cast = (name: string, c: string) => member(name, 'R', 'TX', 'Not Voting', { cast: c });
    const speaker = [cast('A One', 'Jeffries'), cast('B Two', 'Johnson'), cast('C Three', 'Johnson'), member('D Four', 'R', 'TX', 'Present'), member('E Five', 'R', 'TX', 'Not Voting')];
    expect(isCandidateVote(speaker)).toBe(true);
    expect(isCandidateVote(members)).toBe(false);
    expect(isCandidateVote([...members, cast('F Six', 'Guilty-ish')])).toBe(false);
    expect(headings({ group: 'vote' }, speaker)).toEqual(['Johnson 2', 'Jeffries 1', 'Present 1', 'Not voting 1']);
  });

  test('the first rows count across groups and keep the full totals', () => {
    const { groups } = list({ group: 'party' });
    expect(firstRows(groups, 4).map((g) => [g.heading, g.members.length, g.total])).toEqual([
      ['Democrats', 3, 3],
      ['Republicans', 1, 3],
    ]);
    expect(firstRows(groups, 3)).toHaveLength(1);
    expect(firstRows(groups, 60).flatMap((g) => g.members)).toHaveLength(7);
  });
});

describe('splitColumns', () => {
  const to = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  test('reads down the columns, earlier ones longer', () => {
    expect(splitColumns(to(20), 3).map((c) => c.length)).toEqual([7, 7, 6]);
    expect(splitColumns(to(7), 3)).toEqual([[1, 2, 3], [4, 5], [6, 7]]);
    expect(splitColumns(to(6), 3)).toEqual([[1, 2], [3, 4], [5, 6]]);
    expect(splitColumns(to(3), 1)).toEqual([[1, 2, 3]]);
  });

  test('keeps empty columns, so their widths stay', () => {
    expect(splitColumns(to(1), 3)).toEqual([[1], [], []]);
    expect(splitColumns([], 2)).toEqual([[], []]);
  });
});
