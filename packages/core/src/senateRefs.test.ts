import { describe, expect, test } from '@jest/globals';
import { senateVoteRefs, sessionOf } from './senateRefs';

describe('sessionOf', () => {
  test.each([
    [117, '2021-03-01', 1],
    [117, '2022-03-01', 2],
    [117, '2022-01-02', 1], // before Jan 3 still belongs to the first session
    [117, '2022-01-03', 2],
    [117, '2023-01-02', 2], // never above 3
    [117, '2024-06-01', 3],
    [117, '2020-01-01', 1], // never below 1
    [117, '2021-01-01', 1],
  ])('%i %s -> %i', (c, date, s) => {
    expect(sessionOf(c, date)).toBe(s);
  });
});

describe('senateVoteRefs', () => {
  test('finds roll calls in action text, dedupes and sorts by date then roll', () => {
    const refs = senateVoteRefs(
      [
        { actionDate: '2022-02-02', text: 'Confirmed by the Senate. Record Vote Number: 20.' },
        { actionDate: '2021-02-02', text: 'Cloture invoked. Record Vote No: 7' },
        { actionDate: '2021-02-02', text: 'Cloture invoked. Record Vote No: 7' },
        { actionDate: '2021-02-02', text: 'Another. Record Vote Number 3' },
        { actionDate: '2021-02-02', text: 'Nothing here' },
        { actionDate: '2021-03-02', text: 'Repeated Record Vote Number: 7' },
      ],
      117,
    );
    expect(refs.map((r) => [r.session, r.roll, r.date])).toEqual([
      [1, 3, '2021-02-02'], [1, 7, '2021-02-02'], [2, 20, '2022-02-02'],
    ]);
    expect(refs[0]).toMatchObject({ chamber: 'Senate', congress: 117, label: 'Another. Record Vote Number 3' });
  });
  test('actions without text or date', () => {
    expect(senateVoteRefs([{}], 117)).toEqual([]);
    expect(senateVoteRefs([{ text: 'Record Vote Number: 1' }, { text: 'Record Vote Number: 2' }], 117).map((r) => r.roll)).toEqual([1, 2]);
  });
});
