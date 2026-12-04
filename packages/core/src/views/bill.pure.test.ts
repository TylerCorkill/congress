import { describe, expect, test } from '@jest/globals';
import type { BillAction } from '@congress/api/types';
import { actionChamber, actionsNewestFirst, billAmendmentOutcome } from './bill';

const act = (o: Partial<BillAction> & Record<string, unknown>) => o as BillAction;

describe('actionChamber', () => {
  test.each([
    [{ type: 'President' }, 'President'],
    [{ type: 'BecameLaw' }, 'President'],
    [{ type: 'Veto' }, 'President'],
    [{ type: 'Floor', sourceSystem: { name: 'House floor actions' } }, 'House'],
    [{ sourceSystem: { name: 'Senate' } }, 'Senate'],
    [{ sourceSystem: { name: 'Library of Congress' } }, ''],
    [{ sourceSystem: {} }, ''],
    [{}, ''],
  ])('%j', (a, out) => {
    expect(actionChamber(act(a))).toBe(out);
  });
});

describe('actionsNewestFirst', () => {
  test('by date, then time, without changing the input', () => {
    const list = [
      act({ actionDate: '2025-01-01', text: 'a' }),
      act({ actionDate: '2025-02-01', actionTime: '09:00:00', text: 'b' }),
      act({ actionDate: '2025-02-01', actionTime: '15:00:00', text: 'c' }),
      act({ actionDate: '2025-02-01', text: 'd' }),
    ];
    expect(actionsNewestFirst(list).map((a) => a.text)).toEqual(['c', 'b', 'd', 'a']);
    expect(list[0].text).toBe('a');
  });
  test('time ties compare in both directions', () => {
    const timed = act({ actionDate: '2025-02-01', actionTime: '09:00:00', text: 't' });
    const untimed = act({ actionDate: '2025-02-01', text: 'u' });
    expect(actionsNewestFirst([untimed, timed]).map((a) => a.text)).toEqual(['t', 'u']);
    expect(actionsNewestFirst([timed, untimed]).map((a) => a.text)).toEqual(['t', 'u']);
  });
  test('empty', () => {
    expect(actionsNewestFirst([])).toEqual([]);
  });
});

test.each([
  ['Amendment tabled', 'Rejected'],
  ['Amendment fell', 'Rejected'],
  ['Failed', 'Rejected'],
  ['Ruled out of order', 'Rejected'],
  ['Amendment agreed to by voice vote', 'Adopted'],
  ['Adopted', 'Adopted'],
  ['Submitted', 'Other'],
])('billAmendmentOutcome(%s) = %s', (text, out) => {
  expect(billAmendmentOutcome(text)).toBe(out);
});

test('billAmendmentOutcome defaults to Other', () => {
  expect(billAmendmentOutcome()).toBe('Other');
});
