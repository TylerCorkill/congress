import { describe, expect, test } from '@jest/globals';
import type { BillListItem } from '@congress/api/types';
import { billListItem, decemberWeekLaws } from '@congress/test-utils/fixtures/bills';
import { decemberWeekHouseVotes } from '@congress/test-utils/fixtures/houseVotes';
import { decemberWeekSenateVotes } from '@congress/test-utils/fixtures/senate';
import { houseVoteRow, senateVoteRow, type VoteRow } from '../votes';
import { frontPageMoments, type Moment } from './frontPage';

const house = decemberWeekHouseVotes.map((v) => houseVoteRow(v, v));
const senate = decemberWeekSenateVotes.map((v) => senateVoteRow(119, 2, v));
const at = (day: string) => Date.parse(`${day}T12:00:00-05:00`);
const name = (m: Moment) => `${m.bill.type} ${m.bill.number} ${m.kind}`;
const pick = (laws: BillListItem[], votes: VoteRow[], now = at('2026-12-12')) => frontPageMoments(laws, votes, [], now).map(name);

const vote = (over: Partial<VoteRow> = {}): VoteRow => ({
  chamber: 'House',
  congress: 119,
  session: 2,
  roll: 1,
  date: '2026-12-11',
  question: 'On Passage',
  issue: 'HR 1',
  leg: ['HR', '1'],
  title: '',
  result: 'Passed',
  yes: 300,
  no: 100,
  ...over,
});
const on = (type: string, number: string, over: Partial<VoteRow> = {}) => vote({ issue: `${type} ${number}`, leg: [type, number], ...over });
const senateVote = (over: Partial<VoteRow> = {}) => vote({ chamber: 'Senate', question: 'On Passage of the Bill', issue: 'S. 2', leg: undefined, ...over });
const law = (number: string, no: string, date = '2026-12-11', kind = 'Public') =>
  billListItem({ number, latestAction: { actionDate: date, text: `Became ${kind} Law No: ${no}.` } });

describe('frontPageMoments on the week of December 11, 2026', () => {
  test('four moments, newest first', () => {
    expect(frontPageMoments(decemberWeekLaws, house, senate, at('2026-12-12'))).toEqual([
      { kind: 'passage', bill: { congress: 119, type: 'hr', number: 11270 }, date: '2026-12-11', chamber: 'House', session: 2, roll: 355, yes: 376, no: 43 },
      { kind: 'agreement', bill: { congress: 119, type: 'hr', number: 1520 }, date: '2026-12-11', chamber: 'Senate', session: 2, roll: 305, yes: 82, no: 14 },
      { kind: 'law', bill: { congress: 119, type: 'hr', number: 4624 }, date: '2026-12-10', law: '119-162' },
      { kind: 'passage', bill: { congress: 119, type: 'hconres', number: 126 }, date: '2026-12-10', chamber: 'House', session: 2, roll: 354, yes: 213, no: 208 },
    ]);
  });

  test('nothing by December 30', () => {
    expect(frontPageMoments(decemberWeekLaws, house, senate, at('2026-12-30'))).toEqual([]);
  });

  test('no procedural motion, simple resolution, nomination or failed vote is ever one', () => {
    const all = decemberWeekHouseVotes.length + decemberWeekSenateVotes.length;
    const counted = [...house, ...senate].filter((v) => pick([], [v]).length).map((v) => `${v.chamber} ${v.roll}`);
    expect(all).toBe(29);
    expect(counted).toEqual(['House 340', 'House 341', 'House 342', 'House 346', 'House 354', 'House 355', 'Senate 305']);
  });
});

describe('what counts', () => {
  test.each([
    'On Passage',
    'On Motion to Suspend the Rules and Pass',
    'On Motion to Suspend the Rules and Pass, as Amended',
  ])('House "%s" passes a bill or joint resolution', (question) => {
    expect(pick([], [vote({ question }), on('HJRES', '3', { question, roll: 2 })])).toEqual(['hjres 3 passage', 'hr 1 passage']);
  });

  test.each([
    'On Agreeing to the Resolution',
    'On Agreeing to the Resolution, as Amended',
    'On Motion to Suspend the Rules and Agree',
    'On Motion to Suspend the Rules and Agree, as Amended',
  ])('House "%s" counts for a concurrent resolution only', (question) => {
    const votes = [on('HCONRES', '1', { question }), on('SCONRES', '2', { question }), on('HRES', '3', { question }), vote({ question })];
    expect(pick([], votes).sort()).toEqual(['hconres 1 passage', 'sconres 2 passage']);
  });

  test.each([
    'On Motion to Concur in the Senate Amendment',
    'On Motion to Concur in the Senate Amendments',
    'On Motion to Suspend the Rules and Concur in the Senate Amendment',
    'On Motion to Suspend the Rules and Concur in the Senate Amendments',
    'On Motion to Suspend the Rules and Concur in Senate Adt to House Adt to Senate Adt',
  ])('House "%s" agrees to changes', (question) => {
    expect(pick([], [vote({ question })])).toEqual(['hr 1 agreement']);
  });

  test('a House veto override', () => {
    const question = 'Passage, Objections of the President To The Contrary Notwithstanding';
    expect(pick([], [vote({ question })])).toEqual(['hr 1 override']);
    expect(pick([], [vote({ question, result: 'Failed' })])).toEqual([]);
  });

  test.each(['On Passage of the Bill', 'On the Joint Resolution', 'On the Concurrent Resolution'])('Senate "%s"', (question) => {
    expect(pick([], [senateVote({ question, result: 'Bill Passed' })])).toEqual(['s 2 passage']);
  });

  test.each([
    'Motion to Concur in the House Amendment to S. 2; A bill with an amendment in its own title',
    'Motion to Concur in the House Amendments to S. 2; A bill to do a thing',
  ])('Senate "On the Motion" with the title "%s"', (title) => {
    expect(pick([], [senateVote({ question: 'On the Motion', title, result: 'Agreed to' })])).toEqual(['s 2 agreement']);
  });

  test.each([
    'Motion to Concur in the House Amendment to the Senate Amendment to S. 2 with an Amendment (SA 1); A bill',
    'Motion to Concur in the House Amendment to S. 2 with a further amendment; A bill',
    'Motion to Waive: All Applicable Budgetary Discipline Re: S. 2; A bill',
    'Motion to Commit S. 2 to the Committee on Finance; A bill',
  ])('not a Senate "On the Motion" with the title "%s"', (title) => {
    expect(pick([], [senateVote({ question: 'On the Motion', title, result: 'Agreed to' })])).toEqual([]);
  });

  test.each([
    'On the Motion to Table',
    'On Motion to Table',
    'On Motion to Recommit',
    'On the Motion to Proceed',
    'On the Motion to Discharge',
    'On the Cloture Motion',
    'On Cloture on the Motion to Proceed',
    'On Ordering the Previous Question',
    'On Agreeing to the Amendment',
    'On Motion to Concur in the Senate Amendment with an Amendment',
    'On Passage of the Bill, as Amended',
    'on passage',
    '',
  ])('never "%s", in either chamber', (question) => {
    expect(pick([], [vote({ question }), senateVote({ question, title: 'Motion to Concur in the House Amendment' })])).toEqual([]);
  });

  test('neither chamber takes the other’s wording', () => {
    expect(pick([], [vote({ question: 'On Passage of the Bill' }), senateVote({ question: 'On Passage' })])).toEqual([]);
  });

  test.each([
    ['failed', { result: 'Failed' }],
    ['a result that says neither', { result: '' }],
    ['no Yes count', { yes: undefined }],
    ['no No count', { no: undefined }],
    ['no bill', { leg: undefined, issue: '' }],
    ['a nomination', { leg: undefined, issue: 'PN1272-16' }],
    ['a simple resolution', { leg: ['HRES', '4'] as [string, string] }],
  ])('not a vote with %s', (_, over) => {
    expect(pick([], [vote(over)])).toEqual([]);
  });

  test('a law is a bill whose latest action says so', () => {
    expect(pick([law('5', '119-5', '2026-12-11', 'Private')], [])).toEqual(['hr 5 law']);
    const not = [
      billListItem({ latestAction: { actionDate: '2026-12-11', text: 'Signed by President.' } }),
      billListItem({ latestAction: undefined }),
      billListItem({ latestAction: { text: 'Became Public Law No: 119-1.' } as BillListItem['latestAction'] }),
      billListItem({ congress: undefined }),
      billListItem({ type: undefined }),
    ];
    expect(pick(not, [])).toEqual([]);
  });
});

describe('order and limits', () => {
  test('a day: laws, then passage and overrides, then agreement', () => {
    const votes = [
      on('HR', '2', { question: 'On Motion to Concur in the Senate Amendment', roll: 9 }),
      on('HR', '3'),
      on('HR', '4', { question: 'Passage, Objections of the President To The Contrary Notwithstanding', roll: 2 }),
    ];
    expect(pick([law('1', '119-1')], votes)).toEqual(['hr 1 law', 'hr 4 override', 'hr 3 passage', 'hr 2 agreement']);
  });

  test('a newer day comes before an older law', () => {
    expect(pick([law('5', '119-5', '2026-12-10')], [vote()])).toEqual(['hr 1 passage', 'hr 5 law']);
  });

  test('ties: the House before the Senate, then the higher roll number, then the higher law number', () => {
    const votes = [senateVote({ roll: 300 }), on('HR', '3', { roll: 3 }), on('HR', '4', { roll: 4 })];
    expect(pick([], votes)).toEqual(['hr 4 passage', 'hr 3 passage', 's 2 passage']);
    expect(pick([], [...votes].reverse())).toEqual(['hr 4 passage', 'hr 3 passage', 's 2 passage']);
    expect(pick([law('9', '119-99'), law('8', '119-100')], [])).toEqual(['hr 8 law', 'hr 9 law']);
  });

  test('a bill appears once: passed by both chambers, or passed and then made law', () => {
    const both = [on('S', '2', { date: '2026-12-09' }), senateVote({ date: '2026-12-08' })];
    expect(pick([], both)).toEqual(['s 2 passage']);
    expect(frontPageMoments([], both, [], at('2026-12-12'))[0]).toMatchObject({ chamber: 'House' });
    expect(pick([law('1', '119-1')], [vote({ date: '2026-12-09' })])).toEqual(['hr 1 law']);
  });

  test('at most four', () => {
    expect(pick([], [1, 2, 3, 4, 5].map((n) => on('HR', String(n), { roll: n })))).toHaveLength(4);
  });

  test('today and the six days before, in Eastern time', () => {
    const votes = ['2026-12-05', '2026-12-06', '2026-12-12', '2026-12-13'].map((date, i) => on('HR', String(i), { date }));
    // 00:30 on December 13 in UTC is still the 12th in Washington.
    expect(pick([], votes, Date.parse('2026-12-13T00:30:00Z'))).toEqual(['hr 2 passage', 'hr 1 passage']);
    expect(pick([], votes, Date.parse('2026-12-13T05:30:00Z'))).toEqual(['hr 3 passage', 'hr 2 passage']);
  });

  test('a quiet week', () => {
    expect(frontPageMoments([], [], [], at('2026-12-12'))).toEqual([]);
  });
});
