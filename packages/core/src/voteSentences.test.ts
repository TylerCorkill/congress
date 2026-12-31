import { describe, expect, test } from '@jest/globals';
import type { PartyKey } from './format';
import { splitSentence, statusSentence, type StatusVote } from './voteSentences';
import type { PartyTotals } from './votes';

const NOW = new Date('2026-12-31T12:00:00Z');
// Sentences are compared with plain spaces; the no-break spaces have their own tests.
const plain = (s: string) => s.replaceAll('\u00a0', ' ');

const t = (party: PartyKey, yes: number, no: number, nv = 0, present = 0): PartyTotals => ({ party, yes, no, present, nv });
const house355 = [t('R', 168, 43, 6), t('D', 207, 0, 6), t('I', 1, 0)];
const senate301 = [t('R', 51, 0, 2), t('D', 0, 44, 1), t('I', 0, 2)];
const impeachment = [t('R', 1, 52), t('D', 45, 0), t('I', 2, 0)];

const vote = (over: Partial<StatusVote> = {}): StatusVote => ({
  chamber: 'House', question: 'On Passage', result: 'Passed', totals: house355, date: '2026-12-11', ...over,
});
const senate = (over: Partial<StatusVote> = {}) =>
  vote({ chamber: 'Senate', question: 'On the Nomination', result: 'Nomination Confirmed', totals: senate301, date: '2026-12-10', ...over });
const status = (v: StatusVote, now = NOW) => plain(statusSentence(v, now));
const split = (totals: PartyTotals[], opts?: { impeachment?: boolean }) => plain(splitSentence(totals, opts));
const yesNo = (yes: number, no: number) => [t('D', yes, no)];

describe('the ticket examples', () => {
  test('House 355', () => {
    expect(status(vote())).toBe('The House passed it 376 to 43 on December 11.');
    expect(split(house355)).toBe('Every Democrat who voted said yes. One in five Republicans who voted said no.');
  });
  test('Senate 301', () => {
    expect(status(senate())).toBe('The Senate confirmed the nominee 51 to 46 on December 10.');
    expect(split(senate301)).toBe('Every Republican who voted said yes. Every Democrat who voted said no.');
  });
  test('Senate 116-2-33, an impeachment', () => {
    const v = senate({ question: 'Guilty or Not Guilty', result: 'Not Guilty', totals: impeachment, date: '2020-02-05' });
    expect(status(v)).toBe('Not Guilty, 48 to 52, on February 5, 2020.');
    expect(split(impeachment, { impeachment: true })).toBe('Every Democrat who voted said yes. 1 of the 53 Republicans who voted said yes. A yes is a vote of guilty.');
  });
  test('swapping the parties swaps only their names', () => {
    const swapped = house355.map((p) => ({ ...p, party: p.party === 'D' ? 'R' : p.party === 'R' ? 'D' : 'I' }) as PartyTotals);
    expect(split(swapped)).toBe('Every Republican who voted said yes. One in five Democrats who voted said no.');
  });
});

describe('statusSentence', () => {
  test.each([
    'On Passage', 'On Passage of the Bill', 'On the Joint Resolution', 'On Motion to Suspend the Rules and Pass', 'On Motion to Suspend the Rules and Pass, as Amended',
  ])('%s passes or rejects', (question) => {
    expect(status(vote({ question }))).toBe('The House passed it 376 to 43 on December 11.');
    expect(status(vote({ question, result: 'Failed', totals: yesNo(200, 230) }))).toBe('The House rejected it 200 to 230 on December 11.');
  });

  test.each([
    'On Agreeing to the Resolution', 'On the Resolution', 'On the Concurrent Resolution', 'On Motion to Suspend the Rules and Agree',
    'On Motion to Suspend the Rules and Agree, as Amended',
  ])('%s agrees or rejects', (question) => {
    expect(status(vote({ question }))).toBe('The House agreed to it 376 to 43 on December 11.');
    expect(status(vote({ question, result: 'Not Agreed to', totals: yesNo(1, 2) }))).toBe('The House rejected it 1 to 2 on December 11.');
  });

  test('confirmation and rejection, the Senate only', () => {
    expect(status(senate({ result: 'Nomination Rejected', totals: yesNo(46, 51) }))).toBe('The Senate rejected the nominee 46 to 51 on December 10.');
    expect(status(senate({ chamber: 'House' }))).toBe('Nomination Confirmed, 51 to 46, on December 10.');
  });

  test.each([
    ['failed two-thirds with a majority', vote({ question: 'On Motion to Suspend the Rules and Pass', result: 'Failed', totals: yesNo(250, 170), date: '2026-12-09' })],
    ['failed passage with a majority', vote({ result: 'Failed', totals: yesNo(250, 170), date: '2026-12-09' })],
    ['a resolution', vote({ question: 'On the Resolution', result: 'Failed', totals: yesNo(250, 170), date: '2026-12-09' })],
    ['a nomination', senate({ result: 'Nomination Rejected', totals: yesNo(250, 170), date: '2026-12-09' })],
  ])('%s', (_name, v) => {
    expect(status(v)).toBe('It failed 250 to 170 on December 9, short of the votes it needed.');
  });

  test.each([
    ['On the Motion to Table', 'Motion to Table Agreed to'],
    ['On Motion to Recommit', 'Passed'],
    ['On the Cloture Motion', 'Cloture Motion Agreed to'],
    ['On the Cloture Motion', 'Cloture Motion Rejected'],
    ['On Motion to Suspend the Rules and Concur in the Senate Amendment', 'Passed'],
    ['On Overriding the Veto', 'Veto Sustained'],
    ['on passage', 'Passed'],
    ['', 'Confirmed'],
  ])('%j (%s) is the official result', (question, result) => {
    const s = status(senate({ question, result, totals: yesNo(220, 210), date: '2026-12-09' }));
    expect(s).toBe(`${result}, 220 to 210, on December 9.`);
    expect(s).not.toMatch(/passed it|agreed to it|confirmed the nominee/);
  });

  test('a known question with a result that says neither is the official result', () => {
    expect(status(vote({ result: 'Tie' }))).toBe('Tie, 376 to 43, on December 11.');
  });

  test('the Vice President breaks a tie the Senate passes', () => {
    const tie = yesNo(50, 50);
    expect(status(senate({ totals: tie }))).toBe('The Senate confirmed the nominee 50 to 50 on December 10, with the Vice President breaking the tie.');
    expect(status(senate({ question: 'On the Motion to Proceed', result: 'Motion to Proceed Agreed to', totals: tie }))).toBe(
      'Motion to Proceed Agreed to, 50 to 50, on December 10, with the Vice President breaking the tie.',
    );
    // Not for a failed one, a ruling a tie leaves standing, or the House.
    expect(status(senate({ result: 'Nomination Rejected', totals: tie }))).toBe('The Senate rejected the nominee 50 to 50 on December 10.');
    expect(status(senate({ question: 'On the Decision of the Chair', result: 'Decision of Chair Sustained', totals: tie }))).toBe(
      'Decision of Chair Sustained, 50 to 50, on December 10.',
    );
    expect(status(vote({ totals: tie }))).toBe('The House passed it 50 to 50 on December 11.');
  });

  test('the Speaker has no counts, even with members present', () => {
    const v = vote({ question: 'Election of the Speaker', result: 'Johnson (LA)', totals: [t('R', 0, 0, 1, 2)], date: '2025-01-03' });
    expect(status(v)).toBe('Johnson (LA), on January 3, 2025.');
  });

  test('a quorum call', () => {
    const v = vote({ question: 'Call by States', totals: [t('R', 0, 0, 1, 219), t('D', 0, 0, 1, 214)], date: '2025-01-03' });
    expect(status(v)).toBe('433 members answered present on January 3, 2025.');
    expect(status({ ...v, totals: [t('D', 0, 0, 0, 1)] })).toBe('1 member answered present on January 3, 2025.');
  });

  test('nobody voting is the result and date only', () => {
    expect(status(vote({ totals: [t('D', 0, 0, 5)] }))).toBe('Passed, on December 11.');
    expect(status(vote({ totals: [] }))).toBe('Passed, on December 11.');
  });

  test('a yes or no among present votes is a count', () => {
    expect(status(vote({ totals: [t('D', 1, 0, 0, 400)] }))).toBe('The House passed it 1 to 0 on December 11.');
  });

  test('the year, read in Eastern time', () => {
    expect(status(vote({ date: '2025-01-03' }))).toBe('The House passed it 376 to 43 on January 3, 2025.');
    // 2027 in UTC, still 2026 in Washington.
    expect(status(vote(), new Date('2027-01-01T02:00:00Z'))).toBe('The House passed it 376 to 43 on December 11.');
    expect(status(vote(), new Date('2027-01-01T06:00:00Z'))).toBe('The House passed it 376 to 43 on December 11, 2026.');
  });

  test('a missing date or result is left out', () => {
    expect(status(vote({ date: '' }))).toBe('The House passed it 376 to 43.');
    expect(status(vote({ question: 'x', date: '' }))).toBe('Passed, 376 to 43.');
    expect(status(vote({ question: 'Election of the Speaker', date: '' }))).toBe('Passed.');
    expect(status(vote({ totals: [t('D', 0, 0, 0, 2)], date: '' }))).toBe('2 members answered present.');
    expect(status(vote({ result: '' }))).toBe('');
    expect(status(vote({ result: '', totals: [] }))).toBe('');
  });

  test('no-break spaces in the count and the date', () => {
    expect(statusSentence(vote(), NOW)).toBe('The House passed it 376\u00a0to\u00a043 on December\u00a011.');
  });
});

describe('splitSentence', () => {
  test('unanimous yes and unanimous no, the larger party first', () => {
    expect(split([t('D', 200, 0), t('R', 0, 210)])).toBe('Every Republican who voted said no. Every Democrat who voted said yes.');
    expect(split([t('R', 200, 0), t('D', 0, 210)])).toBe('Every Democrat who voted said no. Every Republican who voted said yes.');
  });

  test('all one way comes before a larger split party', () => {
    expect(split([t('R', 100, 120), t('D', 3, 0)])).toBe('Every Democrat who voted said yes. 100 of the 220 Republicans who voted said yes.');
  });

  test('members, not only voters, decide which is larger; Republicans on a tie', () => {
    expect(split([t('R', 1, 0), t('D', 5, 0, 0)])).toMatch(/^Every Democrat/);
    expect(split([t('R', 1, 0, 9), t('D', 5, 0)])).toMatch(/^Every Republican/);
    expect(split([t('D', 5, 0), t('R', 4, 0, 0, 1)])).toMatch(/^Every Republican/);
    expect(split([t('R', 5, 0), t('D', 5, 0)])).toMatch(/^Every Republican/);
  });

  test.each([
    [1, 2, 'One in three'], [1, 3, 'One in four'], [43, 168, 'One in five'], [1, 5, 'One in six'], [1, 6, 'One in seven'],
    [1, 7, 'One in eight'], [1, 8, 'One in nine'], [1, 9, 'One in ten'],
    // Within a point of 1 in 5, at the edge and just past it.
    [21, 79, 'One in five'], [19, 81, 'One in five'],
  ])('%i no to %i yes is %s', (minority, majority, words) => {
    expect(split([t('R', majority, minority)])).toBe(`${words} Republicans who voted said no.`);
  });

  test.each([
    // Just past a point from 1 in 5, under 1 in 10, and no simple fraction at all.
    [2101, 7899], [1, 20], [87, 124], [2, 3],
  ])('%i of them is no simple fraction', (minority, majority) => {
    expect(split([t('R', majority, minority)])).toBe(`${minority} of the ${minority + majority} Republicans who voted said no.`);
  });

  test('overlapping windows take the nearest', () => {
    // 1 in 9 is 11.1% and 1 in 10 is 10%: both are within a point of 10.2% and 10.9%.
    expect(split([t('D', 898, 102)])).toBe('One in ten Democrats who voted said no.');
    expect(split([t('D', 891, 109)])).toBe('One in nine Democrats who voted said no.');
  });

  test('the minority may be the yes side', () => {
    expect(split([t('D', 43, 168)])).toBe('One in five Democrats who voted said yes.');
  });

  test('an even split', () => {
    expect(split([t('R', 20, 20, 3)])).toBe('Republicans split evenly, 20 to 20.');
  });

  test('a party with no yes or no is left out; independents alone say nothing', () => {
    expect(split([t('D', 0, 0, 3, 2), t('R', 2, 0)])).toBe('Every Republican who voted said yes.');
    expect(split([t('I', 2, 0)])).toBe('');
    expect(split([t('I', 2, 0)], { impeachment: true })).toBe('');
    expect(split([t('D', 0, 0, 0, 200), t('R', 0, 0, 200)])).toBe('');
    expect(split([])).toBe('');
  });

  test('present votes are not counted among those who voted', () => {
    expect(split([t('D', 4, 1, 0, 100)])).toBe('One in five Democrats who voted said no.');
  });

  test('no-break spaces', () => {
    expect(splitSentence([t('R', 124, 87)])).toBe('87 of the\u00a0211\u00a0Republicans who voted said no.');
    expect(splitSentence([t('R', 20, 20)])).toBe('Republicans split evenly, 20\u00a0to\u00a020.');
  });
});
