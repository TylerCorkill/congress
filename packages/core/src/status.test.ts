import { describe, expect, test } from '@jest/globals';
import { STAGES, SHORT_STAGE, milestonesFromActions, progressFromActions, stageClass, stageFromLatest, stagesFor, type Stage } from './status';

const act = (text: string, actionCode?: string | number, actionDate = '2025-01-01') => ({ text, actionCode, actionDate });

// One action per rule: by text, and by action code.
const RULE_CASES: [Stage, string, string][] = [
  ['Law', 'Became Public Law No: 119-1.', '36000'],
  ['Vetoed', 'Vetoed by President.', '31000'],
  ['To President', 'Presented to President.', '28000'],
  ['Passed Senate', 'Passed Senate with an amendment', '17000'],
  ['Passed House', 'On passage Passed by the Yeas and Nays', '8000'],
  ['Failed', 'Failed of passage in House', '9000'],
  ['Committee', 'Referred to the Committee on Ways and Means.', '5000'],
  ['Introduced', 'Introduced in House', '1000'],
];

describe('stageFromLatest', () => {
  test.each(RULE_CASES)('%s by text and by code', (stage, text, code) => {
    expect(stageFromLatest({ text })).toBe(stage);
    expect(stageFromLatest({ text: 'zzz', actionCode: code })).toBe(stage);
    expect(stageFromLatest({ text: 'zzz', actionCode: Number.isNaN(Number(code)) ? code : Number(code) })).toBe(stage);
  });
  test('priority: Law beats a mention of the committee', () => {
    expect(stageFromLatest({ text: 'Became Public Law after committee' })).toBe('Law');
  });
  test('defaults to Introduced', () => {
    expect(stageFromLatest(null)).toBe('Introduced');
    expect(stageFromLatest(undefined)).toBe('Introduced');
    expect(stageFromLatest({})).toBe('Introduced');
    expect(stageFromLatest({ text: 'Something else entirely' })).toBe('Introduced');
  });
});

describe('progressFromActions', () => {
  test('only introduced', () => {
    const p = progressFromActions([]);
    expect(p.stage).toBe('Introduced');
    expect([...p.reached]).toEqual(['Introduced']);
    expect(p.terminal).toBeNull();
  });
  test('a chamber pass implies committee', () => {
    const p = progressFromActions([act('Passed House')]);
    expect([...p.reached].sort()).toEqual(['Committee', 'Introduced', 'Passed House']);
    expect(p.stage).toBe('Passed House');
  });
  test('Senate pass implies committee too', () => {
    expect(progressFromActions([act('Passed Senate')]).reached.has('Committee')).toBe(true);
  });
  test('to president implies both chambers', () => {
    const p = progressFromActions([act('Presented to President')]);
    expect(p.reached.has('Passed House') && p.reached.has('Passed Senate')).toBe(true);
    expect(p.stage).toBe('To President');
  });
  test('law clears a veto (override)', () => {
    const p = progressFromActions([act('Vetoed by President'), act('Became Public Law')]);
    expect(p.terminal).toBeNull();
    expect(p.stage).toBe('Law');
  });
  test('a veto or failure is terminal; the first one wins', () => {
    expect(progressFromActions([act('Passed House'), act('Vetoed by President'), act('Failed of passage')])).toMatchObject({ stage: 'Vetoed', terminal: 'Vetoed' });
    expect(progressFromActions([act('Failed of passage in Senate')])).toMatchObject({ stage: 'Failed', terminal: 'Failed' });
  });
  test('actions matching no rule are ignored', () => {
    expect(progressFromActions([act('Nothing relevant')]).stage).toBe('Introduced');
  });
  test('an action matches only its first rule', () => {
    // "Presented to President" would also match nothing later; "Became ... law" must not also count as Committee
    const p = progressFromActions([act('Became Public Law, referred to committee')]);
    expect(p.reached.has('Law')).toBe(true);
  });
});

describe('milestonesFromActions', () => {
  test('first dated action per stage, regardless of input order', () => {
    const later = act('Passed House', undefined, '2025-03-01');
    const earlier = act('Passed House again', undefined, '2025-02-01');
    const m = milestonesFromActions([later, act('Introduced in House', undefined, '2025-01-01'), earlier, act('nothing', undefined, '2025-04-01')]);
    expect(m.get('Passed House')).toBe(earlier);
    expect(m.get('Introduced')?.actionDate).toBe('2025-01-01');
    expect(m.size).toBe(2);
  });
  test('includes terminal stages', () => {
    expect(milestonesFromActions([act('Vetoed by President')]).has('Vetoed')).toBe(true);
  });
  test('missing dates sort as text', () => {
    expect(milestonesFromActions([{ text: 'Introduced' }, { text: 'Introduced again' }]).size).toBe(1);
  });
});

describe('stagesFor', () => {
  test.each([
    ['HR', undefined, ['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Law']],
    ['s', 'Senate', ['Introduced', 'Committee', 'Passed Senate', 'Passed House', 'To President', 'Law']],
    ['hres', 'House', ['Introduced', 'Committee', 'Passed House']],
    ['SRES', 'Senate', ['Introduced', 'Committee', 'Passed Senate']],
    ['hconres', 'House', ['Introduced', 'Committee', 'Passed House', 'Passed Senate']],
    ['sconres', 'Senate', ['Introduced', 'Committee', 'Passed Senate', 'Passed House']],
  ])('%s %s', (type, origin, out) => {
    expect(stagesFor(type, origin)).toEqual(out);
  });
});

test.each([
  ['Law', 'law'], ['To President', 'president'], ['Passed House', 'passed'], ['Passed Senate', 'passed'], ['Vetoed', 'bad'], ['Failed', 'bad'], ['Committee', ''], ['Introduced', ''],
])('stageClass(%s)', (stage, cls) => {
  expect(stageClass(stage)).toBe(cls);
});

test('constants', () => {
  expect(STAGES).toHaveLength(6);
  expect(SHORT_STAGE['To President']).toBe('Pres.');
});
