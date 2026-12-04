import { describe, expect, jest, test } from '@jest/globals';
import { renderHook } from '@testing-library/react';
import { useNavigator } from './nav';

describe('useNavigator', () => {
  test('throws without a provider', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useNavigator())).toThrow(/NavigatorProvider/);
    spy.mockRestore();
  });
});
