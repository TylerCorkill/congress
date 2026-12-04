import { describe, expect, test } from '@jest/globals';
import { withParams } from '../routes';

describe('withParams', () => {
  test('drops empty values and keeps the rest', () => {
    expect(withParams('/votes', { chamber: 'house', session: '', result: null, sort: false, congress: 119 })).toBe('/votes?chamber=house&congress=119');
  });

  test('returns the base path when nothing is left', () => {
    expect(withParams('/members', { state: '' })).toBe('/members');
  });
});
