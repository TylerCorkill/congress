import { describe, expect, test } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colors } from '@congress/ui/tokens';
import { resolveColor } from './colors';

const p = colors.light;

describe('resolveColor', () => {
  test('passes through empty, hex and non-var values', () => {
    expect(resolveColor(undefined, p)).toBeUndefined();
    expect(resolveColor('', p)).toBe('');
    expect(resolveColor('#abcdef', p)).toBe('#abcdef');
    expect(resolveColor('transparent', p)).toBe('transparent');
  });

  test.each(['light', 'dark'] as const)('semantic tokens camel-case into the %s palette', (scheme) => {
    const q = colors[scheme];
    expect(resolveColor('var(--mark)', q)).toBe(q.mark);
    expect(resolveColor(' var(--scale-3) ', q)).toBe(q.scale3);
    expect(resolveColor('var(--on-scale-high)', q)).toBe(q.onScaleHigh);
    expect(resolveColor('var(--button-hover)', q)).toBe(q.buttonHover);
  });

  test('an unknown name comes back unchanged', () => {
    expect(resolveColor('var(--nope)', p)).toBe('var(--nope)');
  });
});

// An unknown name draws nothing and gives no error, so every one core's code names is checked
// (comments aside, and `var(--scale-${n})`, which has no name to check).
const core = join(__dirname, '../../../../packages/core/src');
const named = new Set(
  (readdirSync(core, { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    .flatMap((f) => {
      const code = readFileSync(join(core, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      return [...code.matchAll(/var\(--([A-Za-z0-9-]+)\)/g)].map((m) => m[1]!);
    }),
);

test.each([...named])('core’s var(--%s) is a color in both themes', (name) => {
  for (const q of [colors.light, colors.dark]) expect(resolveColor(`var(--${name})`, q)).toMatch(/^#[0-9a-f]{6}$/);
});
