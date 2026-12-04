import { describe, expect, it } from 'vitest';
import { senateVoteRefs, sessionOf } from './senateRefs';

describe('sessionOf', () => {
  it("counts sessions from Jan 3 of the Congress's first year", () => {
    expect(sessionOf(118, '2023-01-03')).toBe(1);
    expect(sessionOf(118, '2023-12-31')).toBe(1);
    expect(sessionOf(118, '2024-01-02')).toBe(1);
    expect(sessionOf(118, '2024-01-03')).toBe(2);
    expect(sessionOf(118, '2024-12-31')).toBe(2);
  });
  it('clamps to sessions 1 to 3', () => {
    expect(sessionOf(118, '2020-06-01')).toBe(1);
    expect(sessionOf(118, '2025-01-02')).toBe(2);
    expect(sessionOf(118, '2025-01-03')).toBe(3);
    expect(sessionOf(118, '2030-01-03')).toBe(3);
    expect(sessionOf(118, undefined)).toBe(1);
  });
});

describe('senateVoteRefs', () => {
  it('parses Record Vote Numbers, dedupes them and sorts by date', () => {
    const refs = senateVoteRefs(
      [
        { actionDate: '2024-03-22', text: 'Cloture invoked. Record Vote Number: 90.' },
        { actionDate: '2023-05-04', text: 'Confirmed. Record Vote No: 112.' },
        { actionDate: '2023-05-04', text: 'Confirmed. Record Vote No: 112.' },
        { actionDate: '2023-05-04', text: 'Same roll, another text. Record Vote Number 112' },
        { actionDate: '2023-05-04', text: 'Record Vote No.: 111' },
        { actionDate: '2023-05-05', text: 'Received in the Senate.' },
        { text: undefined },
      ],
      118,
    );
    expect(refs.map((r) => [r.session, r.roll, r.date])).toEqual([
      [1, 111, '2023-05-04'],
      [1, 112, '2023-05-04'],
      [2, 90, '2024-03-22'],
    ]);
    expect(refs[0]).toMatchObject({ chamber: 'Senate', congress: 118, label: 'Record Vote No.: 111' });
  });
  it('returns nothing for no actions', () => {
    expect(senateVoteRefs([], 118)).toEqual([]);
  });
});
