import { describe, expect, it } from 'vitest';
import { ordinal, partyKey } from './format';

// A first test so the pipeline (turbo test, Vitest projects, coverage) runs; #44 adds the rest.
describe('format', () => {
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 118, 119].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th', '118th', '119th',
    ]);
  });

  it('reads party keys', () => {
    expect([partyKey('Democratic'), partyKey('republican'), partyKey('Independent'), partyKey(undefined)]).toEqual(['D', 'R', 'I', 'I']);
  });
});
