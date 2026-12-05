import { describe, expect, jest, test } from '@jest/globals';
import { useFonts } from 'expo-font';
import { renderHook } from '@testing-library/react-native';
import { useAppFonts } from './fonts';
import { FACES, face, makeTheme, useTheme } from './theme';

describe('fonts', () => {
  test('useAppFonts loads all eight faces the theme names', async () => {
    const { result } = await renderHook(() => useAppFonts());
    expect(result.current).toEqual([true, null]);
    const files = jest.mocked(useFonts).mock.calls.at(-1)![0] as Record<string, unknown>;
    const names = [...Object.values(FACES.sans), ...Object.values(FACES.serif)];
    expect(Object.keys(files).sort()).toEqual([...names].sort());
    expect(Object.keys(files)).toHaveLength(8);
  });
});

describe('theme', () => {
  test('re-exports the native theme', async () => {
    expect(face('sans', 400).fontFamily).toBe(FACES.sans[400]);
    const { result } = await renderHook(() => useTheme());
    expect(result.current.colors.bg).toMatch(/^#/);
    expect(makeTheme).toBeInstanceOf(Function);
  });
});
