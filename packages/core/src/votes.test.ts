import { describe, expect, test } from '@jest/globals';
import type { HouseVoteMembers } from '@congress/api/generated';
import { houseVoteMembersSpeaker } from '@congress/test-utils/fixtures/houseVotes';
import {
  crossedSet, houseRollCall, houseShares, houseVoteRow, measureHref, normName, normalizeVote, partyTotalsOf, senateVoteRow,
  tallyByParty, totalsTiles, voteKey, voteOutcome, withBioguide, type RollCall, type VoteMember,
} from './votes';

const m = (name: string, party: string, vote: VoteMember['vote'], state = 'CA', bioguideId?: string): VoteMember => ({ name, party, state, vote, bioguideId });
const roll = (members: VoteMember[]): RollCall => ({
  chamber: 'Senate', congress: 119, session: 1, roll: 1, question: '', description: '', result: '', date: '', source: '', members,
});

describe('houseRollCall', () => {
  test('maps a full record', () => {
    const v = {
      congress: 119, sessionNumber: 1, rollCallNumber: 7, voteQuestion: 'On Passage', voteType: 'Yea-and-Nay', result: 'Passed',
      startDate: '2025-01-03T12:00:00-05:00', sourceDataURL: 'https://x',
      results: [{ bioguideID: 'A1', firstName: 'Ann', lastName: 'Lee', voteParty: 'D', voteState: 'CA', voteCast: 'Aye' }],
    } as unknown as HouseVoteMembers;
    expect(houseRollCall(v)).toEqual({
      chamber: 'House', congress: 119, session: 1, roll: 7, question: 'On Passage', description: 'Yea-and-Nay', result: 'Passed',
      date: '2025-01-03T12:00:00-05:00', source: 'https://x',
      members: [{ bioguideId: 'A1', name: 'Ann Lee', lastName: 'Lee', party: 'D', state: 'CA', vote: 'Yes' }],
    });
  });
  test('defaults a sparse record', () => {
    const r = houseRollCall({ results: [{}] } as unknown as HouseVoteMembers);
    expect(r).toMatchObject({ congress: 0, session: 0, roll: 0, question: '', description: '', result: '', date: '', source: '' });
    expect(r.members[0]).toMatchObject({ name: '', party: '', state: '', vote: 'Not Voting' });
    expect(houseRollCall({} as HouseVoteMembers).members).toEqual([]);
    expect(r.members[0]).not.toHaveProperty('lastName');
    expect(r.members[0]).not.toHaveProperty('cast');
  });
  test('keeps a candidate name as cast, and nothing for Present or Not Voting', () => {
    const { members } = houseRollCall(houseVoteMembersSpeaker());
    expect(members.map((x) => [x.lastName, x.vote, x.cast])).toEqual([
      ['Arrington', 'Not Voting', 'Johnson (LA)'],
      ['Pelosi', 'Not Voting', 'Jeffries'],
      ['Present', 'Present', undefined],
      ['Absent', 'Not Voting', undefined],
    ]);
    expect(members[3]).not.toHaveProperty('cast');
  });
});

test.each([
  ['Yea', 'Yes'], ['AYE', 'Yes'], ['Yes', 'Yes'], ['Guilty', 'Yes'], ['Nay', 'No'], ['no', 'No'], ['Not Guilty', 'No'], ['Present', 'Present'],
  ['Not Voting', 'Not Voting'], ['Jeffries', 'Not Voting'], [undefined, 'Not Voting'],
])('normalizeVote(%s) = %s', (input, out) => {
  expect(normalizeVote(input)).toBe(out);
});

test('voteKey', () => {
  expect(voteKey({ chamber: 'Senate', session: 2, roll: 14 })).toBe('S2-14');
});

test.each([
  ['Agreed to', 'passed'], ['Cloture Motion Rejected', 'failed'], ['Not Agreed to', 'failed'], ['Nomination Confirmed', 'passed'],
  ['Veto Sustained', 'failed'], ['Guilty', 'passed'], ['Not Guilty', 'failed'], ['Tie', 'other'], [undefined, 'other'], ['', 'other'],
])('voteOutcome(%s) = %s', (r, out) => {
  expect(voteOutcome(r)).toBe(out);
});

test('senateVoteRow', () => {
  expect(senateVoteRow(119, 1, { roll: 3, date: '2025-01-09', issue: 'PN1', question: 'q', result: 'r', title: 't', yeas: 51, nays: 49 })).toEqual({
    chamber: 'Senate', congress: 119, session: 1, roll: 3, date: '2025-01-09', question: 'q', issue: 'PN1', title: 't', result: 'r', yes: 51, no: 49,
  });
});

describe('houseVoteRow', () => {
  test('list only', () => {
    expect(houseVoteRow({ congress: 119, sessionNumber: 1, rollCallNumber: 5, startDate: '2025-02-01T10:00:00', result: 'Passed', voteType: 'Recorded Vote' })).toEqual({
      chamber: 'House', congress: 119, session: 1, roll: 5, date: '2025-02-01', question: '', issue: '', leg: undefined, title: '',
      kind: 'Recorded Vote', result: 'Passed', yes: undefined, no: undefined,
    });
  });
  test('empty list record', () => {
    expect(houseVoteRow({})).toMatchObject({ congress: 0, session: 0, roll: 0, date: '', result: '' });
  });
  test('with detail and legislation', () => {
    const r = houseVoteRow(
      { congress: 119, legislationType: 'HR', legislationNumber: '12' },
      { voteQuestion: 'On Passage', result: 'Failed', votePartyTotal: [{ yeaTotal: 10, nayTotal: 2 }, { yeaTotal: 5 }, { nayTotal: 3 }] },
    );
    expect(r).toMatchObject({ question: 'On Passage', issue: 'HR 12', leg: ['HR', '12'], result: 'Failed', yes: 15, no: 5 });
  });
  test('legislation without number; detail without totals', () => {
    const r = houseVoteRow({ legislationType: 'HRES' }, { votePartyTotal: [] });
    expect(r).toMatchObject({ issue: 'HRES', leg: ['HRES', ''], yes: undefined, no: undefined });
    expect(houseVoteRow({}, null).question).toBe('');
  });
});

describe('houseShares', () => {
  test('by party type or voteParty', () => {
    const s = houseShares([{ party: { type: 'D' }, yeaTotal: 3, nayTotal: 1 }, { voteParty: 'R', yeaTotal: 1, nayTotal: 3 }]);
    expect(s.d).toBe(0.75);
    expect(s.r).toBe(0.25);
  });
  test('missing or zero votes', () => {
    expect(houseShares(undefined)).toMatchObject({ d: null, r: null });
    expect(houseShares([{ voteParty: 'D' }, { voteParty: 'R', yeaTotal: 0, nayTotal: 0 }]).d).toBeNull();
    expect(houseShares([{ voteParty: 'D', nayTotal: 2 }]).d).toBe(0);
  });
});

test('tallyByParty counts by party and overall', () => {
  const t = tallyByParty(roll([m('a', 'Democratic', 'Yes'), m('b', 'R', 'No'), m('c', 'ID', 'Present'), m('d', 'D', 'Not Voting')]));
  expect(t.D).toEqual({ Yes: 1, No: 0, Present: 0, 'Not Voting': 1 });
  expect(t.R.No).toBe(1);
  expect(t.I.Present).toBe(1);
  expect(t.all).toEqual({ Yes: 1, No: 1, Present: 1, 'Not Voting': 1 });
});

describe('measureHref', () => {
  test.each([
    [{ congress: 119, issue: '', leg: ['HR', '12'] as [string, string] }, '/bill/119/hr/12'],
    [{ congress: 119, issue: 'PN12-3' }, '/nomination/119/12-3'],
    [{ congress: 119, issue: ' pn 44 ' }, '/nomination/119/44'],
    [{ congress: 119, issue: 'H.R. 3684' }, '/bill/119/hr/3684'],
    [{ congress: 119, issue: 'S.Amdt. 12' }, '/amendment/119/samdt/12'],
    [{ congress: 119, issue: 'Treaty Doc 5' }, null],
    [{ congress: 119, issue: 'none' }, null],
    [{ congress: 119, issue: '' }, null],
  ])('%j', (row, href) => {
    expect(measureHref(row)).toBe(href);
  });
});

describe('party totals', () => {
  const members = [m('a', 'D', 'Yes'), m('b', 'D', 'No'), m('c', 'R', 'Present'), m('d', 'R', 'Not Voting'), m('e', 'I', 'Yes')];
  test('partyTotalsOf orders D, I, R and skips absent parties', () => {
    const t = partyTotalsOf(members);
    expect(t.map((x) => x.party)).toEqual(['D', 'I', 'R']);
    expect(t[0]).toEqual({ party: 'D', yes: 1, no: 1, present: 0, nv: 0 });
    expect(t[2]).toEqual({ party: 'R', yes: 0, no: 0, present: 1, nv: 1 });
    expect(partyTotalsOf([m('a', 'R', 'Yes')]).map((x) => x.party)).toEqual(['R']);
  });
  test('totalsTiles includes Present only when non-zero', () => {
    expect(totalsTiles(partyTotalsOf(members)).map((x) => [x.label, x.n])).toEqual([['Yea', 2], ['Nay', 1], ['Present', 1], ['Not voting', 1]]);
    expect(totalsTiles(partyTotalsOf([m('a', 'D', 'Yes')])).map((x) => x.label)).toEqual(['Yea', 'Nay', 'Not voting']);
  });
});

describe('crossedSet', () => {
  test('members who voted against their party majority', () => {
    const ms = [m('a', 'D', 'Yes'), m('b', 'D', 'Yes'), m('c', 'D', 'No'), m('d', 'R', 'No'), m('e', 'R', 'Yes'), m('f', 'R', 'Yes'), m('g', 'R', 'Present')];
    expect([...crossedSet(ms)].map((x) => x.name)).toEqual(['c', 'd']);
  });
  test('a No majority', () => {
    expect([...crossedSet([m('a', 'R', 'No'), m('b', 'R', 'No'), m('c', 'R', 'Yes')])].map((x) => x.name)).toEqual(['c']);
  });
  test('ties have no majority', () => {
    expect(crossedSet([m('a', 'D', 'Yes'), m('b', 'D', 'No')]).size).toBe(0);
  });
});

test('normName folds accents, case and punctuation', () => {
  expect(normName("Luján-O'Brien")).toBe('lujanobrien');
});

describe('withBioguide', () => {
  const ids = new Map([['NV|cortezmasto', 'C1'], ['CA|padilla', 'P1']]);
  test('empty map returns the data itself', () => {
    const d = roll([m('A B', 'D', 'Yes')]);
    expect(withBioguide(d, new Map())).toBe(d);
  });
  test('matches by everything after the first name, then the last word; keeps existing ids', () => {
    const d = roll([
      m('Catherine Cortez Masto', 'D', 'Yes', 'NV'), m('Alex Padilla', 'D', 'Yes'), m('Jo Smith Padilla', 'D', 'Yes'),
      m('Mononym', 'D', 'Yes'), m('Has Id', 'D', 'Yes', 'CA', 'Z9'),
    ]);
    expect(withBioguide(d, ids).members.map((x) => x.bioguideId)).toEqual(['C1', 'P1', 'P1', undefined, 'Z9']);
  });
});
