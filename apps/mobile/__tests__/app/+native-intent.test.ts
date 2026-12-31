import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { router } from 'expo-router';
import { redirectSystemPath } from '../../app/+native-intent';

describe('redirectSystemPath', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('development launch URLs pass through', () => {
    expect(redirectSystemPath({ path: 'congress://?__expo_url=exp://x', initial: true })).toBe('congress://?__expo_url=exp://x');
    expect(redirectSystemPath({ path: 'x/expo-development-client/y', initial: false })).toBe('x/expo-development-client/y');
  });

  test('router paths pass through', () => {
    expect(redirectSystemPath({ path: '/(tabs)/(bills)/bill/119/hr/1', initial: true })).toBe('/(tabs)/(bills)/bill/119/hr/1');
  });

  test('links that are not ours are left to Expo Router', () => {
    expect(redirectSystemPath({ path: 'mailto:a@b.c', initial: true })).toBe('mailto:a@b.c');
  });

  test('cold start returns the tab path', () => {
    expect(redirectSystemPath({ path: 'congress://bill/119/hr/1', initial: true })).toBe('/(tabs)/(bills)/bill/119/hr/1');
    expect(redirectSystemPath({ path: 'https://example.com/#/bills', initial: true })).toBe('/(tabs)/(bills)');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  test('while running it navigates with the anchor and returns null', () => {
    expect(redirectSystemPath({ path: 'https://example.com/member/P000197', initial: false })).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/(members)/member/P000197', { withAnchor: true });
  });

  // Every kind of /votes address opens in the Votes tab with its query, app scheme or web link.
  test.each([
    'chamber=house',
    'chamber=senate',
    'congress=118',
    'session=1',
    'result=failed',
    'sort=margin',
    'offset=50',
    'chamber=house&congress=119&session=1&result=passed&sort=margin&offset=50',
    'chamber=both',
  ])('a link to /votes?%s', (query) => {
    const path = `/(tabs)/(votes)/votes?${query}`;
    expect(redirectSystemPath({ path: `congress://votes?${query}`, initial: true })).toBe(path);
    expect(redirectSystemPath({ path: `https://example.com/votes?${query}`, initial: false })).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(path, { withAnchor: true });
  });

  test('/browse/house-votes opens the Votes tab on the House', () => {
    expect(redirectSystemPath({ path: 'congress://browse/house-votes', initial: true })).toBe('/(tabs)/(votes)/votes?chamber=house');
    expect(redirectSystemPath({ path: 'congress://browse/house-votes?congress=118', initial: true })).toBe('/(tabs)/(votes)/votes?congress=118&chamber=house');
  });
});
