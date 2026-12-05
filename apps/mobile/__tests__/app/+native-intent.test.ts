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
});
