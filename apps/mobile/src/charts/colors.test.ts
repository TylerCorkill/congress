import { describe, expect, test } from '@jest/globals';
import { colors, ramps } from '@congress/ui/tokens';
import { resolveColor } from './colors';

const p = colors.light;

describe('resolveColor', () => {
  test('passes through empty, hex and non-var values', () => {
    expect(resolveColor(undefined, p)).toBeUndefined();
    expect(resolveColor('', p)).toBe('');
    expect(resolveColor('#abcdef', p)).toBe('#abcdef');
    expect(resolveColor('transparent', p)).toBe('transparent');
  });

  test('semantic tokens camel-case into the palette', () => {
    expect(resolveColor('var(--c-D)', p)).toBe(p.cD);
    expect(resolveColor(' var(--surface-2) ', p)).toBe(p.surface2);
    expect(resolveColor('var(--c-other)', p)).toBe(p.cOther);
  });

  test('ramp steps and white', () => {
    expect(resolveColor('var(--color-blue-300)', p)).toBe(ramps.blue['300']);
    expect(resolveColor('var(--color-white)', p)).toBe(ramps.white);
  });

  test('unknown tokens and ramp steps come back unchanged', () => {
    expect(resolveColor('var(--color-blue-999)', p)).toBe('var(--color-blue-999)');
    expect(resolveColor('var(--color-pink-100)', p)).toBe('var(--color-pink-100)');
    expect(resolveColor('var(--nope)', p)).toBe('var(--nope)');
  });
});
