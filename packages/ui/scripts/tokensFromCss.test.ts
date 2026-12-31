import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generate, oklchToSrgb, parseTokens, render } from './tokensFromCss';

type Parts = { ramps?: string; light?: string; dark?: string; mediaDark?: string; inline?: string; theme?: string; media?: string; spacing?: string };

const DARK = '--text: var(--color-white); --shadow: none;';
const THEME = '--text-body: 1rem; --text-body--line-height: 1.5rem;';
const TABLET = '@media (width >= 43.75rem) { :root { --text-body: 1.25rem; } }';

/** A tokens.css with just enough in it, each part replaceable. */
const css = (p: Parts = {}) => `
@theme static { --color-*: initial; ${p.ramps ?? '--color-white: #fff; --color-blue-500: oklch(66.4% 0.175 260.1);'} }
:root { ${p.light ?? '--text: var(--color-blue-500); --shadow: 0 1px 2px rgb(17 26 43 / 0.06);'} }
@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ${p.mediaDark ?? p.dark ?? DARK} } }
:root[data-theme='dark'] { ${p.dark ?? DARK} }
@theme inline { ${p.inline ?? '--color-ink: var(--text); --color-text: var(--text); --shadow-pop: 0 6px 20px rgb(17 26 42 / 0.18);'} }
@theme static { --font-*: initial; ${p.theme ?? THEME} }
${p.media ?? TABLET}
@theme { --spacing: 0.25rem; ${p.spacing ?? '--breakpoint-md: 48rem; --spacing-card-lg: 24px;'} }
`;

const REAL = readFileSync(join(__dirname, '../src/tokens.css'), 'utf8');

describe('the three steps', () => {
  const media = `
    @media (width >= 43.75rem) { :root { --text-body: 1.25rem; } }
    @media (width >= 68.75rem) { :root { --text-body--line-height: 2rem; } }`;

  test('each step overrides the one below, and the breakpoints come from the blocks', () => {
    const t = parseTokens(css({ media }));
    expect(t.type.phone.body).toEqual({ fontSize: 16, lineHeight: 24 });
    expect(t.type.tablet.body).toEqual({ fontSize: 20, lineHeight: 24 });
    expect(t.type.desktop.body).toEqual({ fontSize: 20, lineHeight: 32 });
    expect(t.breakpoints).toEqual({ tablet: 700, md: 768, desktop: 1100 });
  });

  test('without a desktop block desktop copies tablet and starts at 1100', () => {
    const t = parseTokens(css());
    expect(t.type.desktop).toEqual(t.type.tablet);
    expect(t.breakpoints.desktop).toBe(1100);
  });

  test.each([
    ['no width block', ''],
    ['three width blocks', `${media} @media (width >= 90rem) { :root {} }`],
    ['a desktop block that is not wider', `${TABLET} @media (width >= 40rem) { :root {} }`],
  ])('rejects %s', (_, bad) => {
    expect(() => parseTokens(css({ media: bad }))).toThrow('expected a tablet');
  });
});

describe('type values', () => {
  test('a unitless line height multiplies the font size of its step', () => {
    const t = parseTokens(css({ theme: '--text-body: 17px; --text-body--line-height: 1.55;' }));
    expect(t.type.phone.body.lineHeight).toBe(26.35);
    expect(t.type.tablet.body.lineHeight).toBe(31);
  });

  test('tracking takes a bare 0 or em', () => {
    const t = parseTokens(css({ theme: `${THEME} --text-body--letter-spacing: 0; --tracking-none: 0; --tracking-caps: 0.08em;` }));
    expect(t.type.phone.body.letterSpacing).toBe(0);
    expect(t.tracking).toEqual({ none: 0, caps: 0.08 });
  });

  test('an alias resolves at each step, for size, line height, weight and tracking', () => {
    const theme = `
      --text-panel: 1.5rem; --text-panel--line-height: 1.25; --text-panel--font-weight: 700; --text-panel--letter-spacing: -0.02em;
      --text-title: var(--text-panel); --text-title--line-height: var(--text-panel--line-height);
      --text-title--font-weight: var(--text-panel--font-weight); --text-title--letter-spacing: var(--text-panel--letter-spacing);
      --text-page-title: var(--text-title); --text-page-title--line-height: var(--text-title--line-height);`;
    const media = `@media (width >= 43.75rem) { :root {
      --text-panel: 2rem; --text-panel--line-height: 1.5; --text-panel--font-weight: 600; --text-panel--letter-spacing: -0.01em; } }`;
    const t = parseTokens(css({ theme, media }));
    expect(t.type.phone.title).toEqual({ fontSize: 24, lineHeight: 30, fontWeight: 700, letterSpacing: -0.48 });
    expect(t.type.tablet.title).toEqual({ fontSize: 32, lineHeight: 48, fontWeight: 600, letterSpacing: -0.32 });
    expect(t.type.tablet.pageTitle).toEqual({ fontSize: 32, lineHeight: 48 });
  });

  test.each([
    ['an unknown variable', '--text-body: var(--text-gone);', 'unknown variable --text-gone'],
    ['a style with no size', '--text-body--line-height: 1;', 'unknown variable --text-body'],
    ['an alias cycle', '--text-body: var(--text-body);', 'var() cycle --text-body -> --text-body'],
    ['a style with no line height', '--text-body: 1rem;', 'expected rem or px, got '],
    ['a size in em', '--text-body: 1em;', 'expected rem or px, got 1em'],
    ['tracking in px', `${THEME} --tracking-caps: 1px;`, 'expected em, got 1px'],
  ])('rejects %s', (_, theme, message) => {
    expect(() => parseTokens(css({ theme, media: '@media (width >= 43.75rem) {}' }))).toThrow(message);
  });
});

describe('the other tokens', () => {
  test('font lists hold only family names: a var() stands for its fallback, or nothing', () => {
    const theme = `${THEME} --font-sans: var(--font-karla, 'Karla'), -apple-system, 'Segoe UI', sans-serif;
      --font-serif: var(--font-none), var(--font-two, 'Libre Caslon Text', Georgia), serif;`;
    const { fonts } = parseTokens(css({ theme }));
    expect(fonts.sans).toEqual(['Karla', '-apple-system', 'Segoe UI', 'sans-serif']);
    expect(fonts.serif).toEqual(['Libre Caslon Text', 'Georgia', 'serif']);
  });

  test('colours, aliases, shadows, radii, weights, fonts and spacing', () => {
    const theme = `${THEME} --font-weight-bold: 700; --radius-card: 6px; --font-sans: var(--font-x, 'Public Sans'), Roboto,; --leading-none: 1;`;
    const t = parseTokens(css({ theme, ramps: '--color-white: #FFF; --color-black: #0A0A0A; --color-blue-500: oklch(0.664 0.175 260.1); --other: 1;' }));
    expect(t.ramps).toMatchObject({ white: '#ffffff', black: '#0a0a0a' });
    expect(t.colors.light.text).toBe((t.ramps.blue as Record<string, string>)['500']);
    expect(t.colors.dark.text).toBe('#ffffff');
    expect(t.utilityAliases).toEqual({ ink: 'text' });
    expect(t.shadows.card.dark).toBeNull();
    expect(t.shadows.card.light).toMatchObject({ offsetY: 1, blur: 2, color: '#111a2b', opacity: 0.06 });
    expect(t.fontWeights).toEqual({ bold: 700 });
    expect(t.radii).toEqual({ card: 6 });
    expect(t.fonts.sans).toEqual(['Public Sans', 'Roboto']);
    expect(t.spacing).toEqual({ unit: 4, cardLg: 24 });
  });

  test('differing dark blocks', () => {
    expect(() => parseTokens(css({ mediaDark: '--text: #000000;' }))).toThrow(
      "tokens.css: the prefers-color-scheme dark block and :root[data-theme='dark'] differ; they must stay identical.",
    );
  });

  test.each([
    ['a ramp colour it cannot read', { ramps: '--color-red-500: red;' }, "can't convert --color-red-500: red"],
    ['a token that is not a colour', { light: '--text: 12px;' }, '--text resolves to 12px, not a colour'],
    ['an unknown colour variable', { light: '--text: var(--nope);' }, 'unknown variable --nope'],
    ['a shadow it cannot read', { inline: '' }, "can't parse shadow undefined"],
    ['a missing layout breakpoint', { spacing: '' }, 'expected rem or px, got undefined'],
  ])('rejects %s', (_, parts, message) => {
    expect(() => parseTokens(css(parts))).toThrow(message);
  });

  test('a missing or unterminated block', () => {
    expect(() => parseTokens('')).toThrow('no block matching');
    expect(() => parseTokens('@theme static { --color-*: initial;')).toThrow('unterminated block');
  });
});

describe('oklchToSrgb', () => {
  test('black, white and gamut mapping', () => {
    expect(oklchToSrgb([0, 0.1, 0])).toEqual([0, 0, 0]);
    expect(oklchToSrgb([1, 0.1, 0])).toEqual([1, 1, 1]);
    // Just outside sRGB (clipping is close enough), and far outside (chroma is lowered).
    for (const lch of [[0.6, 0.25, 29], [0.9, 0.4, 150], [0.5, 0.4, 260], [0.97, 0.3, 90], [0.81, 0.2, 200]] as const) {
      for (const c of oklchToSrgb([...lch])) expect(c >= 0 && c <= 1).toBe(true);
    }
  });
});

describe('generate', () => {
  const file = (current: string | null) => ({
    read: jest.fn(() => {
      if (current === null) throw new Error('ENOENT');
      return current;
    }),
    write: jest.fn<(text: string) => void>(),
  });
  const fresh = render(parseTokens(css()));

  test('writes the file', () => {
    const f = file(null);
    expect(generate(css(), false, f)).toBe(true);
    expect(f.write).toHaveBeenCalledWith(fresh);
  });

  test('--check passes on a current file and fails on a stale or missing one, writing nothing', () => {
    const stale = file('old');
    expect(generate(css(), true, file(fresh))).toBe(true);
    expect(generate(css(), true, stale)).toBe(false);
    expect(generate(css(), true, file(null))).toBe(false);
    expect(stale.write).not.toHaveBeenCalled();
  });

  test('the committed tokens.generated.ts matches tokens.css', () => {
    expect(render(parseTokens(REAL))).toBe(readFileSync(join(__dirname, '../src/tokens.generated.ts'), 'utf8'));
  });
});

describe('the type scale of tokens.css', () => {
  // name: [desktop, tablet, phone] px, line height, tracking (em), weight
  const TABLE = {
    wordmark: [80, 60, 36, 1.1, -0.03, 400],
    display: [64, 54, 42, 1.12, -0.02, 400],
    displayMd: [48, 42, 32, 1.15, -0.02, 400],
    displaySm: [36, 32, 28, 1.22, -0.02, 400],
    section: [34, 32, 28, 1.22, -0.02, 400],
    panel: [24, 24, 24, 1.25, -0.02, 400],
    item: [20, 19, 19, 1.4, 0, 400],
    lede: [21, 20, 19, 1.65, 0, 400],
    standfirst: [21, 20, 18, 1.6, 0, 400],
    reading: [18, 18, 18, 1.7, 0, 400],
    voteTotal: [76, 72, 58, 1, -0.03, 400],
    figure: [38, 34, 30, 1.25, 0, 400],
    figureSm: [24, 24, 24, 1.25, 0, 400],
    body: [17, 17, 17, 1.55, 0, 400],
    bodyStrong: [17, 17, 17, 1.55, 0, 700],
    small: [16, 16, 16, 1.5, 0, 400],
    caption: [15, 15, 15, 1.5, 0, 400],
    chart: [13, 13, 13, 1.2, 0, 400],
    label: [13, 13, 13, 1.35, 0.08, 700],
  } as const;
  const ALIASES = { displayXl: 'displayMd', title: 'panel', heading: 'bodyStrong', bodyLg: 'body', control: 'small' } as const;
  const { type } = parseTokens(REAL);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const STEPS = [
    ['desktop', 0],
    ['tablet', 1],
    ['phone', 2],
  ] as const;

  test.each(STEPS)('%s matches the design table', (step, column) => {
    for (const [name, row] of Object.entries(TABLE)) {
      const fontSize = row[column];
      const [, , , lineHeight, tracking, fontWeight] = row;
      expect([name, type[step][name]]).toEqual([
        name,
        { fontSize, lineHeight: round2(lineHeight * fontSize), fontWeight, letterSpacing: round2(tracking * fontSize) },
      ]);
    }
  });

  test.each(['desktop', 'tablet', 'phone'] as const)('%s: an old name is its new style, and there are no other styles', (step) => {
    for (const [old, name] of Object.entries(ALIASES)) expect(type[step][old]).toEqual(type[step][name]);
    expect(Object.keys(type[step]).sort()).toEqual([...Object.keys(TABLE), ...Object.keys(ALIASES)].sort());
  });
});
