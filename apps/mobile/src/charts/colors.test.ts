import { describe, expect, test } from '@jest/globals';
import { resolveColor as resolveNative } from '@congress/ui/native';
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

  test('the new roles and the old names, in both themes', () => {
    for (const q of [colors.light, colors.dark]) {
      expect(resolveColor('var(--mark)', q)).toBe(q.mark);
      expect(resolveColor('var(--scale-3)', q)).toBe(q.scale3);
      expect(resolveColor('var(--on-scale-high)', q)).toBe(q.onScaleHigh);
      expect(resolveColor('var(--on-masthead)', q)).toBe(q.onMasthead);
      expect(resolveColor('var(--button-hover)', q)).toBe(q.buttonHover);
      expect(resolveColor('var(--navy)', q)).toBe(q.masthead);
      expect(resolveColor('var(--navy-field)', q)).toBe(q.band);
      expect(resolveColor('var(--success)', q)).toBe(q.text);
      expect(resolveColor('var(--surface-2)', q)).toBe(q.bg);
      expect(resolveColor('var(--accent-soft)', q)).toBe(q.scale2);
      expect(resolveColor('var(--no)', q)).toBe(q.no);
      expect(q.no).not.toBe(q.danger);
    }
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

// Every CSS variable the charts, their legends and their data name.
const CHART_VARS = [
  'c-D', 'c-R', 'c-I', 'c-pass', 'c-other', 'c-fail', 'c-house', 'c-ext',
  'text', 'muted', 'mark', 'surface', 'surface-2', 'border', 'accent',
  'scale-1', 'scale-2', 'scale-3', 'scale-4', 'scale-5',
  'color-white',
  ...Object.keys(ramps.blue).map((step) => `color-blue-${step}`),
].map((n) => `var(--${n})`);

describe.each(['light', 'dark'] as const)('%s chart colors', (scheme) => {
  const q = colors[scheme];

  test.each(CHART_VARS)('both copies of resolveColor agree on %s', (v) => {
    const hex = resolveColor(v, q)!;
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(resolveNative(v, q)).toBe(hex);
  });
});
