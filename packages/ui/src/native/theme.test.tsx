import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, useColorScheme } from 'react-native';
import { renderHook } from '@congress/test-utils/native';
import { breakpoints, colors, ramps, type } from '../tokens.generated';
import { FACES, face, LARGE_TEXT, makeTheme, maxScale, MIN_TOUCH, num, resolveColor, slopFor, useLargeText, useTheme } from './theme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
const scheme = useColorScheme as jest.Mock;

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });

afterEach(() => {
  scheme.mockReturnValue('light');
  setWindow(390);
});

describe('constants and helpers', () => {
  test('face picks the registered face for a family and weight', () => {
    expect(face()).toEqual({ fontFamily: FACES.sans[400] });
    expect(face('sans', 500)).toEqual({ fontFamily: 'Karla_400Regular' });
    expect(face('sans', 600)).toEqual({ fontFamily: 'Karla_700Bold' });
    expect(face('serif', 700)).toEqual({ fontFamily: 'LibreCaslonText_400Regular' });
  });

  test('italic changes the serif only', () => {
    expect(face('serif', 600, true)).toEqual({ fontFamily: 'LibreCaslonText_400Regular_Italic' });
    expect(face('sans', 400, true)).toEqual({ fontFamily: FACES.sans[400] });
  });

  test('num is tabular lining figures', () => {
    expect(num.fontVariant).toEqual(['tabular-nums', 'lining-nums']);
  });

  test('maxScale caps and MIN_TOUCH', () => {
    expect(maxScale.control).toBeGreaterThan(maxScale.tag);
    expect(MIN_TOUCH).toBe(44);
  });

  test('slopFor grows a box to the minimum touch size, never negative', () => {
    expect(slopFor(32)).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });
    expect(slopFor(31)).toEqual({ top: 7, bottom: 7, left: 7, right: 7 });
    expect(slopFor(60)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

describe('resolveColor', () => {
  test('finds the new roles and the old names in both themes', () => {
    for (const p of [colors.light, colors.dark]) {
      expect(resolveColor('var(--mark)', p)).toBe(p.mark);
      expect(resolveColor('var(--scale-3)', p)).toBe(p.scale3);
      expect(resolveColor('var(--on-scale-low)', p)).toBe(p.onScaleLow);
      expect(resolveColor('var(--color-on-masthead)', p)).toBe(p.onMasthead);
      expect(resolveColor('var(--button-hover)', p)).toBe(p.buttonHover);
      expect(resolveColor('var(--navy)', p)).toBe(p.masthead);
      expect(resolveColor('var(--on-accent)', p)).toBe(p.onButton);
      expect(resolveColor('var(--gold)', p)).toBe(p.accent);
      expect(resolveColor('var(--danger-soft)', p)).toBe(p.bg);
      expect(resolveColor('var(--yes)', p)).toBe(p.yes);
      expect(p.yes).not.toBe(p.success);
    }
  });

  const p = colors.light;
  test('passes plain colours through', () => {
    expect(resolveColor('#fff', p)).toBe('#fff');
  });
  test('resolves ramp steps', () => {
    expect(resolveColor('var(--color-blue-600)', p)).toBe(ramps.blue['600']);
  });
  test('an unknown ramp step or ramp falls back to the css text', () => {
    expect(resolveColor('var(--color-blue-999)', p)).toBe('var(--color-blue-999)');
    expect(resolveColor('var(--color-nope-100)', p)).toBe('var(--color-nope-100)');
  });
  test('resolves white', () => {
    expect(resolveColor('var(--color-white)', p)).toBe(ramps.white);
  });
  test('resolves semantic tokens, with utility aliases and a fallback', () => {
    expect(resolveColor('var(--surface-2)', p)).toBe(p.surface2);
    expect(resolveColor('var(--c-D)', p)).toBe(p.cD);
    expect(resolveColor('var(--color-ink)', p)).toBe(p.text);
    expect(resolveColor('var(--line-strong)', p)).toBe(p.borderStrong);
    expect(resolveColor('var(--color-line)', p)).toBe(p.border);
    expect(resolveColor('var(--missing, red)', p)).toBe('var(--missing, red)');
  });
});

describe('makeTheme', () => {
  test('the step defaults from wide and can be given', () => {
    expect(makeTheme('light', false).step).toBe('phone');
    expect(makeTheme('light', true).step).toBe('tablet');
    expect(makeTheme('light', true, 'desktop').step).toBe('desktop');
    expect(makeTheme('light', false, 'tablet').text('display').fontSize).toBe(type.tablet.display.fontSize);
  });

  test('phone and wide pick the type scale', () => {
    const phone = makeTheme('light', false);
    const wide = makeTheme('light', true);
    expect(phone.wide).toBe(false);
    expect(wide.wide).toBe(true);
    expect(wide.text('display').fontSize).toBeGreaterThan(phone.text('display').fontSize as number);
  });

  test('text takes a family and weight', () => {
    const t = makeTheme('light', false);
    expect(t.text('body').fontFamily).toBe(FACES.sans[400]);
    expect(t.text('body', { weight: 600, family: 'serif' }).fontFamily).toBe(FACES.serif[600]);
    expect(t.text('body', { family: 'serif', italic: true }).fontFamily).toBe('LibreCaslonText_400Regular_Italic');
  });

  test('the card shadow exists in light and not in dark', () => {
    expect(makeTheme('light', false).shadow.card.boxShadow).toBeTruthy();
    expect(makeTheme('dark', false).shadow.card).toEqual({});
    expect(makeTheme('dark', false).cardShadow).toBeNull();
    expect(makeTheme('dark', false).shadow.pop.boxShadow).toBeTruthy();
  });

  test('focus ring uses the scheme accent; color() resolves against the palette', () => {
    const d = makeTheme('dark', false);
    expect(d.focusRing).toEqual({ outlineWidth: 3, outlineStyle: 'solid', outlineColor: colors.dark.accent, outlineOffset: 3 });
    expect(d.color('var(--c-D)')).toBe(colors.dark.cD);
    expect(d.scheme).toBe('dark');
  });
});

describe('useTheme', () => {
  test('light and phone by default', async () => {
    const { result } = await renderHook(() => useTheme());
    expect(result.current.scheme).toBe('light');
    expect(result.current.wide).toBe(false);
  });

  test('follows the system scheme', async () => {
    scheme.mockReturnValue('dark');
    const { result } = await renderHook(() => useTheme());
    expect(result.current.scheme).toBe('dark');
    expect(result.current.colors).toBe(colors.dark);
  });

  test.each([
    [390, 'phone', false],
    [699, 'phone', false],
    [700, 'tablet', false],
    [767, 'tablet', false],
    [768, 'tablet', true],
    [820, 'tablet', true],
    [1099, 'tablet', true],
    [1100, 'desktop', true],
    [1360, 'desktop', true],
  ] as const)('at %i: %s text, wide %s', async (width, step, wide) => {
    setWindow(width);
    const { result } = await renderHook(() => useTheme());
    expect(result.current.step).toBe(step);
    expect(result.current.wide).toBe(wide);
    expect(result.current.text('display').fontSize).toBe(type[step].display.fontSize);
  });

  test.each([
    [390, 28, 24],
    [820, 32, 24],
    [1360, 36, 24],
  ])('at %ipx: text() of a new style and of an old name', async (width, displaySm, title) => {
    setWindow(width);
    const { result } = await renderHook(() => useTheme());
    expect(result.current.text('displaySm')).toMatchObject({ fontSize: displaySm, lineHeight: Math.round(displaySm * 122) / 100, letterSpacing: Math.round(displaySm * -2) / 100 });
    expect(result.current.text('title')).toEqual({ fontSize: title, lineHeight: 30, letterSpacing: -0.48, fontFamily: FACES.sans[400] });
  });

  test('the md breakpoint is the layout split', () => {
    expect(breakpoints).toEqual({ tablet: 700, md: 768, desktop: 1100 });
  });

  test('the theme is a stable object', async () => {
    const { result, rerender } = await renderHook(() => useTheme());
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
  });
});

describe('useLargeText', () => {
  test.each([
    [1, false],
    [1.353, false],
    [LARGE_TEXT, true],
    [3.571, true],
  ])('at a font scale of %f: %s', async (fontScale, large) => {
    Dimensions.set({ window: { width: 390, height: 800, scale: 2, fontScale } });
    const { result } = await renderHook(() => useLargeText());
    expect(result.current).toBe(large);
  });
});
