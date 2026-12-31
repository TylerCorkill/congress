// The work behind native-tokens.mjs: the text of src/tokens.css in, the text of
// src/tokens.generated.ts out. No file access, so Jest can test it (it can't import an
// .mjs file here). Node strips the types when native-tokens.mjs imports it, so only
// erasable TypeScript syntax (no enums, namespaces or parameter properties).

const REM = 16;
/** The desktop text step's breakpoint while tokens.css has no block for it. */
const DESKTOP_DEFAULT = 1100;

// ---------- OKLCH -> sRGB (CSS Color 4, section 13 "Gamut mapping") ----------

type Triple = [number, number, number];

const toRad = (d: number) => (d * Math.PI) / 180;

function oklabToLinearSrgb([L, a, b]: Triple): Triple {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearSrgbToOklab([r, g, b]: Triple): Triple {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const encode = (c: number) => (Math.abs(c) <= 0.0031308 ? 12.92 * c : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055));
const decode = (c: number) => (Math.abs(c) <= 0.04045 ? c / 12.92 : Math.sign(c) * ((Math.abs(c) + 0.055) / 1.055) ** 2.4);

const lchToSrgb = ([L, C, H]: Triple) => oklabToLinearSrgb([L, C * Math.cos(toRad(H)), C * Math.sin(toRad(H))]).map(encode) as Triple;
const inGamut = (rgb: Triple, eps = 0.000001) => rgb.every((c) => c >= -eps && c <= 1 + eps);
const clip = (rgb: Triple) => rgb.map((c) => Math.min(1, Math.max(0, c))) as Triple;
const deltaEOK = (rgb1: Triple, rgb2: Triple) => {
  const [a, b] = [rgb1, rgb2].map((rgb) => linearSrgbToOklab(rgb.map(decode) as Triple));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** OKLCH (L 0..1, C, H degrees) to sRGB 0..1, gamut mapped per CSS Color 4. */
export function oklchToSrgb([L, C, H]: Triple): Triple {
  if (L >= 1) return [1, 1, 1];
  if (L <= 0) return [0, 0, 0];
  const direct = lchToSrgb([L, C, H]);
  if (inGamut(direct)) return direct;
  const JND = 0.02;
  const EPSILON = 0.0001;
  if (deltaEOK(clip(direct), direct) < JND) return clip(direct);
  let min = 0;
  let max = C;
  let minInGamut = true;
  let clipped = clip(direct);
  while (max - min > EPSILON) {
    const chroma = (min + max) / 2;
    const current = lchToSrgb([L, chroma, H]);
    if (minInGamut && inGamut(current)) {
      min = chroma;
      continue;
    }
    clipped = clip(current);
    const E = deltaEOK(clipped, current);
    if (E < JND) {
      if (JND - E < EPSILON) return clipped;
      minInGamut = false;
      min = chroma;
    } else {
      max = chroma;
    }
  }
  return clipped;
}

const hex = (rgb: Triple) => '#' + clip(rgb).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');

// ---------- parsing tokens.css ----------

type Decls = Map<string, string>;
export type Step = 'phone' | 'tablet' | 'desktop';
export type TypeStyle = { fontSize: number; lineHeight: number; fontWeight?: number; letterSpacing?: number };

/** The body of the block that opens at or after `from`. */
function blockAt(css: string, from: number, what: string): string {
  const open = css.indexOf('{', from);
  let depth = 0;
  for (let j = open; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}' && --depth === 0) return css.slice(open + 1, j);
  }
  throw new Error(`tokens.css: unterminated block ${what}`);
}

/** The body of the first block whose selector/at-rule header matches `head`. */
function block(css: string, head: RegExp): string {
  const i = css.search(head);
  if (i < 0) throw new Error(`tokens.css: no block matching ${head}`);
  return blockAt(css, i, String(head));
}

/** Top-level `--name: value;` declarations of a block body, in order. */
function decls(body: string): Decls {
  const out: Decls = new Map();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim());
  return out;
}

const VAR = /^var\((--[\w-]+)\)$/;

/** The value of a variable, following var() aliases through the lookup. */
function follow(lookup: (name: string) => string | undefined, name: string, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`tokens.css: var() cycle ${[...seen, name].join(' -> ')}`);
  const value = lookup(name);
  if (value === undefined) throw new Error(`tokens.css: unknown variable ${name}`);
  const v = VAR.exec(value);
  return v ? follow(lookup, v[1], [...seen, name]) : value;
}

const camel = (s: string) => s.replace(/-+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
const round2 = (n: number) => Math.round(n * 100) / 100;
const remPx = (v: string | undefined) => {
  const m = /^(-?[\d.]+)(rem|px)$/.exec(v ?? '');
  if (!m) throw new Error(`tokens.css: expected rem or px, got ${v}`);
  return m[2] === 'rem' ? Number(m[1]) * REM : Number(m[1]);
};
const em = (v: string) => {
  if (v === '0') return 0;
  const m = /^(-?[\d.]+)em$/.exec(v);
  if (!m) throw new Error(`tokens.css: expected em, got ${v}`);
  return Number(m[1]);
};
/** A line height in px: unitless ones are a multiple of the font size. */
const lineHeightPx = (v: string, fontSize: number) => (/^\d*\.?\d+$/.test(v) ? round2(Number(v) * fontSize) : remPx(v));

// Ramps (the first @theme static block).
function parseRamps(css: string) {
  const ramps: Record<string, string | Record<string, string>> = {};
  const source: Record<string, Record<string, string>> = {};
  const byName: Decls = new Map(); // --color-blue-700 -> #...
  for (const [name, value] of decls(block(css, /@theme static\s*\{\s*--color-\*/))) {
    if (!name.startsWith('--color-')) continue;
    let out: string;
    const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
    if (ok) out = hex(oklchToSrgb([Number(ok[1]) / (ok[2] ? 100 : 1), Number(ok[3]), Number(ok[4])]));
    else if (/^#[0-9a-f]{3}$/i.test(value)) out = '#' + [...value.slice(1)].map((c) => c + c).join('').toLowerCase();
    else if (/^#[0-9a-f]{6}$/i.test(value)) out = value.toLowerCase();
    else throw new Error(`tokens.css: can't convert ${name}: ${value}`);
    byName.set(name, out);
    const m = /^--color-([a-z]+)-(\d+)$/.exec(name);
    if (m) {
      ((ramps[m[1]] ??= {}) as Record<string, string>)[m[2]] = out;
      (source[m[1]] ??= {})[m[2]] = value;
    } else {
      ramps[name.slice('--color-'.length)] = out;
    }
  }
  return { ramps, source, byName };
}

function parseShadow(value: string | undefined) {
  if (value === 'none') return null;
  const m = /^(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?\s+([\d.]+)(?:px)?\s+rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/.exec(value ?? '');
  if (!m) throw new Error(`tokens.css: can't parse shadow ${value}`);
  const [x, y, blur, r, g, b, a] = m.slice(1).map(Number);
  const color = '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
  return { boxShadow: value as string, offsetX: x, offsetY: y, blur, color, opacity: a };
}

// Semantic tokens: light is the plain :root block, dark the forced-dark block. The
// prefers-color-scheme block must match it (CLAUDE.md: the two dark blocks stay identical).
function parseColors(css: string, rampHex: Decls) {
  const light = decls(block(css, /(^|\n):root\s*\{/));
  const dark = decls(block(css, /:root\[data-theme='dark'\]\s*\{/));
  const mediaDark = decls(block(css, /:root:not\(\[data-theme='light'\]\)\s*\{/));
  if (JSON.stringify([...mediaDark]) !== JSON.stringify([...dark]))
    throw new Error("tokens.css: the prefers-color-scheme dark block and :root[data-theme='dark'] differ; they must stay identical.");

  const SKIP = new Set(['--shadow']); // a box-shadow, emitted under shadows
  const semantic = (scheme: Decls) => {
    const out: Record<string, string> = {};
    for (const name of light.keys()) {
      if (SKIP.has(name)) continue;
      const value = follow((n) => rampHex.get(n) ?? scheme.get(n) ?? light.get(n), name);
      if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`tokens.css: ${name} resolves to ${value}, not a colour`);
      out[camel(name.slice(2))] = value;
    }
    return out;
  };
  return { colors: { light: semantic(light), dark: semantic(dark) }, light, dark };
}

/**
 * The width blocks, `@media (width >= …)`: the tablet one, then optionally the desktop one.
 * Each step's declarations override the step below, as the CSS cascade does.
 */
function parseSteps(css: string, base: Decls) {
  const blocks = [...css.matchAll(/@media \(width >= ([\d.]+(?:rem|px))\)/g)].map((m) => ({
    width: remPx(m[1]),
    decls: decls(blockAt(css, m.index, m[0])),
  }));
  const [tablet, desktop] = blocks;
  if (!tablet || blocks.length > 2 || (desktop && desktop.width <= tablet.width))
    throw new Error('tokens.css: expected a tablet @media (width >= …) block, then at most one wider desktop block.');
  const tabletDecls: Decls = new Map([...base, ...tablet.decls]);
  return {
    steps: { phone: base, tablet: tabletDecls, desktop: new Map([...tabletDecls, ...(desktop?.decls ?? [])]) } satisfies Record<Step, Decls>,
    widths: { tablet: tablet.width, desktop: desktop?.width ?? DESKTOP_DEFAULT },
  };
}

/** Every text-* style of one step, aliases resolved at that step. */
function typeScale(names: string[], step: Decls) {
  const out: Record<string, TypeStyle> = {};
  for (const name of names) {
    const at = (suffix: string) => {
      const key = `--text-${name}${suffix}`;
      return step.has(key) ? follow((n) => step.get(n), key) : undefined;
    };
    const fontSize = remPx(follow((n) => step.get(n), `--text-${name}`));
    const style: TypeStyle = { fontSize, lineHeight: lineHeightPx(at('--line-height') ?? '', fontSize) };
    const weight = at('--font-weight');
    if (weight) style.fontWeight = Number(weight);
    const spacing = at('--letter-spacing');
    if (spacing) style.letterSpacing = round2(em(spacing) * fontSize);
    out[camel(name)] = style;
  }
  return out;
}

/** The design tokens of tokens.css as plain values. */
export function parseTokens(source: string) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const { ramps, source: rampSource, byName } = parseRamps(css);
  const { colors, light, dark } = parseColors(css, byName);

  // The Tailwind colour utilities whose name differs from the token (text-ink is --text).
  const inline = decls(block(css, /@theme inline\s*\{/));
  const utilityAliases: Record<string, string> = {};
  for (const [name, value] of inline) {
    const m = /^--color-([\w-]+)$/.exec(name);
    const v = /^var\(--([\w-]+)\)$/.exec(value);
    if (m && v && m[1] !== v[1]) utilityAliases[camel(m[1])] = camel(v[1]);
  }

  const shadows = {
    card: { light: parseShadow(light.get('--shadow')), dark: parseShadow(dark.get('--shadow')) },
    pop: parseShadow(inline.get('--shadow-pop')),
  };

  // Type, weights, tracking, radii, fonts (the second @theme static block).
  const theme = decls(block(css, /@theme static\s*\{\s*--font-\*/));
  const fontWeights: Record<string, number> = {};
  const tracking: Record<string, number> = {};
  const radii: Record<string, number> = {};
  const fonts: Record<string, string[]> = {};
  const names = new Set<string>();
  for (const [name, value] of theme) {
    let m;
    if ((m = /^--font-weight-([\w-]+)$/.exec(name))) fontWeights[camel(m[1])] = Number(value);
    else if ((m = /^--tracking-([\w-]+)$/.exec(name))) tracking[camel(m[1])] = em(value);
    else if ((m = /^--radius-([\w-]+)$/.exec(name))) radii[camel(m[1])] = remPx(value);
    else if ((m = /^--font-(sans|serif|mono)$/.exec(name)))
      // var(--font-karla, 'Karla') stands for its fallback (next/font sets the variable on the
      // web only). Unwrap before splitting: the var() has a comma of its own.
      fonts[m[1]] = value
        .replace(/var\(\s*--[\w-]+\s*(?:,\s*([^()]*))?\)/g, '$1')
        .split(',')
        .map((f) => f.trim().replace(/^'(.*)'$/, '$1'))
        .filter(Boolean);
    else if ((m = /^--text-([\w-]+?)(?:--[\w-]+)?$/.exec(name))) names.add(m[1]);
  }

  const { steps, widths } = parseSteps(css, theme);
  const type = {
    phone: typeScale([...names], steps.phone),
    tablet: typeScale([...names], steps.tablet),
    desktop: typeScale([...names], steps.desktop),
  };

  // Spacing and the layout breakpoint (the last @theme block): the base unit and the named steps.
  const spacingDecls = decls(block(css, /@theme\s*\{\s*--spacing:/));
  const spacing: Record<string, number> = {};
  for (const [name, value] of spacingDecls) {
    const m = /^--spacing(?:-([\w-]+))?$/.exec(name);
    if (m) spacing[m[1] ? camel(m[1]) : 'unit'] = remPx(value);
  }
  const breakpoints = { tablet: widths.tablet, md: remPx(spacingDecls.get('--breakpoint-md')), desktop: widths.desktop };

  return { ramps, rampSource, colors, utilityAliases, shadows, fonts, fontWeights, tracking, radii, spacing, type, breakpoints };
}

// ---------- output ----------

const json = (v: unknown) => JSON.stringify(v, null, 2).replace(/"([A-Za-z_$][\w$]*)":/g, '$1:');

/** The text of tokens.generated.ts for these tokens. */
export function render(t: ReturnType<typeof parseTokens>): string {
  const rampComment = Object.entries(t.rampSource)
    .map(([ramp, steps]) => `//   ${ramp}: ${Object.entries(steps).map(([s, v]) => `${s} ${v.replace(/^oklch\((.*)\)$/, '$1')}`).join(', ')}`)
    .join('\n');
  const scale = (s: Record<string, TypeStyle>) => json(s).replace(/\n/g, '\n  ');

  return `// GENERATED by packages/ui/scripts/native-tokens.mjs from src/tokens.css. Do not edit:
// change tokens.css and run \`npm run codegen\` (or \`npm run codegen -w @congress/ui\`).
//
// The design tokens as plain values for React Native (@congress/ui/tokens). Colours are
// sRGB hex converted from tokens.css's OKLCH (CSS Color 4 gamut mapping); sizes are px for
// a 16px root. The web keeps using tokens.css and its Tailwind utilities.
//
// Sources (OKLCH L C H):
${rampComment}

/** The seven 11-step ramps (neutral adds 850) plus white, as sRGB hex. */
export const ramps = ${json(t.ramps)} as const;

/** Semantic colour tokens (tokens.css --bg, --surface-2, --c-D, ... camelCased), per scheme. */
export const colors = ${json(t.colors)} as const;

export type ColorScheme = keyof typeof colors;
export type ColorToken = keyof typeof colors.light;
export type Palette = { readonly [K in ColorToken]: string };

/** Tailwind colour utilities named differently from their token: text-ink is colors.*.text. */
export const colorUtilities = ${json(t.utilityAliases)} as const;

/** Font families: the first entry is the design-system face; the rest are web fallbacks. */
export const fonts = ${json(t.fonts)} as const;

export const fontWeights = ${json(t.fontWeights)} as const;

/** Letter spacing in em (multiply by the font size for React Native's px). */
export const tracking = ${json(t.tracking)} as const;

export type TypeStyle = { fontSize: number; lineHeight: number; fontWeight?: number; letterSpacing?: number };
export type TypeToken = keyof typeof type.phone;

/**
 * The text-* scale in px (16px root): fontSize, lineHeight, and where the token fixes them
 * fontWeight and letterSpacing (px). \`phone\` is below breakpoints.tablet, \`desktop\` at or
 * above breakpoints.desktop and \`tablet\` between them.
 */
export const type = {
  phone: ${scale(t.type.phone)},
  tablet: ${scale(t.type.tablet)},
  desktop: ${scale(t.type.desktop)},
} as const satisfies Record<'phone' | 'tablet' | 'desktop', Record<string, TypeStyle>>;

/** Corner radii in px. */
export const radii = ${json(t.radii)} as const;

/** Spacing in px: \`unit\` is the 4px grid step (p-4 = 4 * unit), the rest are named steps. */
export const spacing = ${json(t.spacing)} as const;

/**
 * Width breakpoints in px: \`tablet\` and \`desktop\` step the type scale; md (48rem) is the
 * phone/desktop layout split.
 */
export const breakpoints = { tablet: ${t.breakpoints.tablet}, md: ${t.breakpoints.md}, desktop: ${t.breakpoints.desktop} } as const;

export type Shadow = { boxShadow: string; offsetX: number; offsetY: number; blur: number; color: string; opacity: number };

/**
 * Shadows: card (none in dark mode, where --border separates surfaces) and pop (tooltips,
 * menus). boxShadow is the CSS value (React Native's boxShadow style takes it as is); the
 * parts suit shadowOffset/shadowRadius/shadowColor/shadowOpacity and Android elevation.
 */
export const shadows: { card: Record<ColorScheme, Shadow | null>; pop: Shadow } = ${json(t.shadows)};
`;
}

/**
 * Generate from the CSS and write it, or with `check` only compare. False when the check
 * finds the file stale (missing counts as stale).
 */
export function generate(css: string, check: boolean, file: { read: () => string; write: (text: string) => void }): boolean {
  const out = render(parseTokens(css));
  if (!check) {
    file.write(out);
    return true;
  }
  try {
    return file.read() === out;
  } catch {
    return false;
  }
}
