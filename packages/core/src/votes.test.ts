import { describe, expect, test } from '@jest/globals';
import type { HouseVoteMembers } from '@congress/api/generated';
import { houseVoteMembersSpeaker } from '@congress/test-utils/fixtures/houseVotes';
import {
  billRef, byLastName, citedBill, crossedSet, houseRollCall, houseVoteTime, senateVoteTime, voteFacts, voteQuestionText, voteTitle, houseShares, houseVoteRow, measureHref, normName, normalizeVote, partyTotalsOf, senateVoteRow,
  tallyByParty, totalsTiles, voteKey, voteListRow, voteOutcome, withBioguide, type RollCall, type VoteMember, type VoteRow,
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

describe('a roll call in words', () => {
  test('billRef and citedBill take either chamber\'s wording', () => {
    expect(billRef('HR', '1')).toEqual({ type: 'hr', number: 1 });
    expect(citedBill('H.J. Res. 213')).toEqual({ type: 'hjres', number: 213 });
    expect(citedBill('S.Con.Res. 40')).toEqual({ type: 'sconres', number: 40 });
    expect(citedBill('S. 2')).toEqual({ type: 's', number: 2 });
    for (const cite of ['PN1272-16', 'Treaty Doc. 117-3', 'S.Amdt. 6883', '']) expect(citedBill(cite)).toBeNull();
    expect(billRef(undefined, 1)).toBeNull();
    expect(billRef('HR', undefined)).toBeNull();
  });

  test('voteQuestionText', () => {
    expect(voteQuestionText('On Passage of the Bill')).toBe('On passage of the bill');
    expect(voteQuestionText('On Motion to Recommit')).toBe('On motion to recommit');
    expect(voteQuestionText('On the Cloture Motion', 'S.Amdt. 1')).toBe('On the cloture motion, S.Amdt. 1');
    expect(voteQuestionText('On the Motion to Table', 'S.Amdt. 1')).toBe('On the motion to table S.Amdt. 1');
    expect(voteQuestionText('On the Amendment S.Amdt. 1', 'S.Amdt. 1')).toBe('On the Amendment S.Amdt. 1');
    expect(voteQuestionText('On Overriding the Veto')).toBe('On overriding the veto');
    expect(voteQuestionText('On the Decision of the Chair')).toBe('On the Decision of the Chair');
    expect(voteQuestionText('', 'S.Amdt. 1')).toBe('');
  });

  test.each([
    ['a bill with its title', { bill: { type: 'hr' as const, number: 1 }, billTitle: 'T', menuTitle: 'no' }, 'T'],
    ['a bill without', { bill: { type: 'hr' as const, number: 1 }, menuTitle: 'no' }, 'H.R. 1'],
    ['no measure', { measure: '', menuTitle: 'no' }, 'Q'],
    ['a nomination', { measure: 'PN1', documentTitle: 'Confirmation: Jane Roe' }, 'Jane Roe'],
    ['a nomination from the menu', { measure: 'PN1', menuTitle: 'Motion to Invoke Cloture: Jane Roe' }, 'Jane Roe'],
    ['a nomination from its description', { measure: 'PN1', description: 'Confirmation: Jane Roe' }, 'Jane Roe'],
    ['a nomination with nothing', { measure: 'PN1' }, 'Q'],
    ['a repeated number', { measure: 'Treaty Doc. 1-2', menuTitle: 'Treaty Doc. 1-2; A treaty' }, 'A treaty'],
    ['only the number', { measure: 'Treaty Doc. 1-2', menuTitle: 'Treaty Doc. 1-2', documentTitle: 'Doc' }, 'Doc'],
    ['a description', { measure: 'Treaty Doc. 1-2', description: 'D' }, 'D'],
    ['nothing', { measure: 'Treaty Doc. 1-2' }, 'Q'],
  ])('voteTitle: %s', (_name, src, title) => {
    expect(voteTitle({ measure: 'H.R. 1', question: 'Q', ...src })).toBe(title);
  });

  const facts = (over: Partial<Parameters<typeof voteFacts>[0]>) =>
    voteFacts({ chamber: 'Senate', congress: 119, session: 1, measure: '', bill: null, question: '', result: '', date: '', time: '', ...over });

  test.each([
    ['1/2', 'A simple majority'], ['3/5', 'Three fifths'], ['2/3', 'Two thirds'], ['3/4', 'Three quarters'], ['1/4', '1/4'],
  ])('majority %s', (majority, text) => {
    expect(facts({ majority })[0]).toEqual({ label: 'Needed', text });
  });

  test('linked measures', () => {
    expect(facts({ measure: 'TDoc 118-4A' })[0]).toEqual({ label: 'Treaty', text: 'TDoc 118-4A', href: '/treaty/118/4/A' });
    expect(facts({ measure: 'PN odd' })[0]).toEqual({ label: 'Nomination', text: 'PN odd' });
    expect(facts({ measure: 'S.Amdt. 1' }).map((f) => f.label)).toEqual(['Session']);
  });

  test('house and senate times, in Eastern', () => {
    // 02:00 UTC is 10 p.m. the day before in July.
    expect(houseVoteTime('2025-07-04T02:00:00Z')).toEqual({ day: '2025-07-03', date: 'July 3, 2025', time: '10:00 p.m.' });
    expect(houseVoteTime('2025-01-03T00:05:00-05:00').time).toBe('12:05 a.m.');
    expect(houseVoteTime('2025-01-03T12:00:00-05:00').time).toBe('12:00 p.m.');
    expect(houseVoteTime('junk')).toEqual({ day: '', date: '', time: '' });
    expect(houseVoteTime(undefined).day).toBe('');
    expect(senateVoteTime('February 5, 2020,  04:09 PM')).toEqual({ day: '2020-02-05', date: 'February 5, 2020', time: '4:09 p.m.' });
    expect(senateVoteTime('February 5, 2020')).toEqual({ day: '2020-02-05', date: 'February 5, 2020', time: '' });
    expect(senateVoteTime('Smarch 5, 2020')).toEqual({ day: '', date: '', time: '' });
    expect(senateVoteTime(undefined, '2020-02-06')).toEqual({ day: '2020-02-06', date: 'February 6, 2020', time: '' });
  });

  test('byLastName: last name, state, then full name', () => {
    const who = (name: string, lastName: string | undefined, state = 'CA'): VoteMember => ({ ...m(name, 'D', 'Yes', state), lastName });
    const sorted = [
      who('Chris Van Hollen', 'Van Hollen', 'MD'), who('Zed Adams', 'Adams', 'TX'), who('Catherine Cortez Masto', 'Cortez Masto', 'NV'), who('Amy Adams', 'Adams', 'TX'),
      who('Bo Adams', 'Adams', 'AL'), who('Durbin', undefined, 'IL'), who('Ernst', undefined, 'IA'),
    ].sort(byLastName);
    expect(sorted.map((x) => x.name)).toEqual(['Bo Adams', 'Amy Adams', 'Zed Adams', 'Catherine Cortez Masto', 'Durbin', 'Ernst', 'Chris Van Hollen']);
  });
});

describe('voteListRow', () => {
  const house = (over: Partial<VoteRow> = {}): VoteRow => ({ chamber: 'House', congress: 119, session: 2, roll: 355, date: '2026-12-11', question: 'On Passage', issue: 'HR 11270', leg: ['HR', '11270'], title: '', result: 'Passed', yes: 376, no: 43, kind: 'Yea-and-Nay', ...over });
  const senate = (over: Partial<VoteRow> = {}): VoteRow => ({ chamber: 'Senate', congress: 119, session: 2, roll: 305, date: '2026-12-11', question: 'On the Motion', issue: 'H.R. 1520', title: 'An old title about transplants', result: 'Motion Agreed to', yes: 82, no: 14, ...over });

  test('a House bill vote, with and without the bill title', () => {
    expect(voteListRow(house(), { billTitle: 'Farm Act' })).toEqual({
      key: 'H2-355', chamber: 'House', roll: 355, href: '/house-vote/119/2/355', number: 'House vote 355', date: 'Dec 11', title: 'Farm Act', question: 'On passage',
      measureLabel: 'H.R. 11270', measureHref: '/bill/119/hr/11270', totals: 'ready', yes: 376, no: 43, result: 'Passed', pending: false,
    });
    expect(voteListRow(house())).toMatchObject({ title: 'H.R. 11270', question: 'On passage' });
  });

  test('a House vote with no bill: the question is the title, alone', () => {
    expect(voteListRow(house({ question: 'On Motion to Adjourn', leg: undefined, issue: '' }))).toMatchObject({ title: 'On Motion to Adjourn', question: '', measureLabel: '', measureHref: null });
  });

  test('a Senate bill vote takes the bill title, never senate.gov’s text', () => {
    expect(voteListRow(senate(), { billTitle: 'Appropriations Act' })).toMatchObject({ title: 'Appropriations Act', question: 'On the motion', result: 'Motion Agreed to', measureHref: '/bill/119/hr/1520' });
    expect(voteListRow(senate()).title).toBe('H.R. 1520');
  });

  test('a nomination has the menu title without its prefix, and its PN is the linked measure', () => {
    const row = voteListRow(senate({ question: 'On the Nomination', issue: 'PN1272-16', title: 'Confirmation: Zachary Paul West, to be a judge' }));
    expect(row).toMatchObject({ title: 'Zachary Paul West, to be a judge', question: 'On the nomination', measureLabel: 'PN1272-16', measureHref: '/nomination/119/1272-16' });
    expect(voteListRow(senate({ issue: 'PN5', title: 'Motion to Invoke Cloture: Jane Roe' })).title).toBe('Jane Roe');
  });

  test('a treaty takes senate.gov’s text, else the question', () => {
    expect(voteListRow(senate({ issue: 'Treaty Doc. 117-3', title: 'Protocol with Finland' })).title).toBe('Protocol with Finland');
    expect(voteListRow(senate({ issue: 'Treaty Doc. 117-3', title: '' }))).toMatchObject({ title: 'On the motion', question: '' });
  });

  test('amendment votes: the bill title, the amendment and its author in the question', () => {
    const h = voteListRow(house({ question: 'On Agreeing to the Amendment', amendment: 'H.Amdt. 12', amendmentAuthor: 'Rep. Smith' }), { billTitle: 'Farm Act' });
    expect(h).toMatchObject({ title: 'Farm Act', question: 'On agreeing to the amendment H.Amdt. 12: Rep. Smith' });
    expect(voteListRow(house({ amendmentAuthor: 'Rep. Smith' })).question).toBe('On passage');
    expect(voteListRow(senate({ question: 'On the Amendment S.Amdt. 6883' }), { billTitle: 'B' })).toMatchObject({ title: 'B', question: 'On the amendment S.Amdt. 6883' });
  });

  test('quorum calls and Speaker elections give no totals and no reason', () => {
    for (const question of ['On the Quorum Call', 'Election of the Speaker']) {
      const r = voteListRow(house({ question, leg: undefined, issue: '' }), { note: 'x' });
      expect(r).toMatchObject({ title: question, question: '', totals: 'none' });
      expect(r.yes).toBeUndefined();
      expect(r.totalsNote).toBeUndefined();
    }
    expect(voteListRow(house({ yes: 0, no: 0 })).totals).toBe('none');
  });

  test('before the detail: the vote type; totals to come, or not to be had', () => {
    const waiting = house({ question: '', leg: undefined, issue: '', yes: undefined, no: undefined });
    expect(voteListRow(waiting, { pending: true })).toMatchObject({ title: 'Yea-and-Nay vote', question: '', totals: 'loading', pending: true });
    expect(voteListRow({ ...waiting, leg: ['HR', '1'], issue: 'HR 1' })).toMatchObject({ title: 'H.R. 1', question: 'Yea-and-Nay vote', totals: 'none' });
    expect(voteListRow({ ...waiting, kind: undefined }, { note: 'Needs a key' })).toMatchObject({ title: 'Roll-call vote', totalsNote: 'Needs a key', date: 'Dec 11' });
    expect(voteListRow({ ...waiting, date: '' }).date).toBe('');
  });
});

test('houseVoteRow keeps the amendment and its author', () => {
  expect(houseVoteRow({ amendmentType: 'HAMDT', amendmentNumber: '12', amendmentAuthor: 'Rep. Smith' })).toMatchObject({ amendment: 'H.Amdt. 12', amendmentAuthor: 'Rep. Smith' });
});

test('a nomination takes the menu title over the document’s, so the list and the page agree', () => {
  expect(voteTitle({ measure: 'PN5', question: 'Q', menuTitle: 'Confirmation: Jane Roe, to be a U.S. Judge', documentTitle: 'Jane Roe, to be a United States Judge' })).toBe('Jane Roe, to be a U.S. Judge');
});
