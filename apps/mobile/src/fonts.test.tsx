import { describe, expect, jest, test } from '@jest/globals';
import { useFonts } from 'expo-font';
import { renderHook } from '@testing-library/react-native';
import { useAppFonts } from './fonts';
import { FACES, face, makeTheme, useTheme } from './theme';

describe('fonts', () => {
  test('useAppFonts loads every face the theme can name, and no other', async () => {
    const { result } = await renderHook(() => useAppFonts());
    expect(result.current).toEqual([true, null]);
    const loaded = Object.keys(jest.mocked(useFonts).mock.calls.at(-1)![0] as Record<string, unknown>);
    const named = (['sans', 'serif'] as const).flatMap((family) =>
      ([400, 500, 600, 700] as const).flatMap((weight) => [false, true].map((italic) => face(family, weight, italic).fontFamily!)),
    );
    for (const name of named) expect(loaded).toContain(name);
    expect([...new Set(named)].sort()).toEqual([...loaded].sort());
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
