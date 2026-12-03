// Generates src/tokens.generated.ts (exported as @congress/ui/tokens) from src/tokens.css,
// which stays the single source of truth. React Native has no CSS variables and its
// support for oklch() varies by version, so the native app reads plain values from here:
//
// - ramps: every --color-<ramp>-<step> converted from OKLCH to sRGB hex, gamut mapped the
//   way CSS Color 4 does it (lower the chroma at the same lightness and hue until the colour
//   is within a just-noticeable difference of its clipped sRGB version);
// - colors.light / colors.dark: the semantic tokens (--bg, --accent, --c-D, ...) resolved
//   through var() to hex, camelCased (surface-2 -> surface2, c-D -> cD);
// - type: the text-* scale in px for a 16px root, for phones and for >= 48rem;
// - fontWeights, tracking (em), radii, spacing (px), shadows, breakpoints, fonts.
//
// Run by `npm run codegen` (turbo `codegen` task of @congress/ui), or directly:
// `node packages/ui/scripts/native-tokens.mjs` (add --check to fail when the file is stale).

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src/tokens.css');
const OUT = join(root, 'src/tokens.generated.ts');
const REM = 16;

// ---------- OKLCH -> sRGB (CSS Color 4, section 13 "Gamut mapping") ----------

const toRad = (d) => (d * Math.PI) / 180;

function oklabToLinearSrgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearSrgbToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const encode = (c) => (Math.abs(c) <= 0.0031308 ? 12.92 * c : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055));
const decode = (c) => (Math.abs(c) <= 0.04045 ? c / 12.92 : Math.sign(c) * ((Math.abs(c) + 0.055) / 1.055) ** 2.4);

const lchToSrgb = ([L, C, H]) => oklabToLinearSrgb([L, C * Math.cos(toRad(H)), C * Math.sin(toRad(H))]).map(encode);
const inGamut = (rgb, eps = 0.000001) => rgb.every((c) => c >= -eps && c <= 1 + eps);
const clip = (rgb) => rgb.map((c) => Math.min(1, Math.max(0, c)));
const deltaEOK = (rgb1, rgb2) => {
  const [a, b] = [rgb1, rgb2].map((rgb) => linearSrgbToOklab(rgb.map(decode)));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** OKLCH (L 0..1, C, H degrees) to sRGB 0..1, gamut mapped per CSS Color 4. */
export function oklchToSrgb([L, C, H]) {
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

const hex = (rgb) => '#' + clip(rgb).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');

// ---------- parsing tokens.css ----------

const css = readFileSync(SRC, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first block whose selector/at-rule header matches `head`. */
function block(head) {
  const i = css.search(head);
  if (i < 0) throw new Error(`tokens.css: no block matching ${head}`);
  const open = css.indexOf('{', i);
  let depth = 0;
  for (let j = open; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}' && --depth === 0) return css.slice(open + 1, j);
  }
  throw new Error(`tokens.css: unterminated block ${head}`);
}

/** Top-level `--name: value;` declarations of a block body, in order. */
function decls(body) {
  const out = new Map();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim());
  return out;
}

const camel = (s) => s.replace(/-+([a-zA-Z0-9])/g, (_, c) => c.toUpperCase());
const remPx = (v) => {
  const m = /^(-?[\d.]+)(rem|px)$/.exec(v);
  if (!m) throw new Error(`tokens.css: expected rem or px, got ${v}`);
  return m[2] === 'rem' ? Number(m[1]) * REM : Number(m[1]);
};
const em = (v) => {
  const m = /^(-?[\d.]+)em$/.exec(v);
  if (!m) throw new Error(`tokens.css: expected em, got ${v}`);
  return Number(m[1]);
};

// 1. Ramps (the first @theme static block).
const rampDecls = decls(block(/@theme static\s*\{\s*--color-\*/));
const ramps = {};
const rampSource = {};
const rampHex = new Map(); // --color-blue-700 -> #...
for (const [name, value] of rampDecls) {
  if (!name.startsWith('--color-') || name === '--color-*') continue;
  let out;
  const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (ok) out = hex(oklchToSrgb([Number(ok[1]) / (ok[2] ? 100 : 1), Number(ok[3]), Number(ok[4])]));
  else if (/^#[0-9a-f]{3}$/i.test(value)) out = '#' + [...value.slice(1)].map((c) => c + c).join('').toLowerCase();
  else if (/^#[0-9a-f]{6}$/i.test(value)) out = value.toLowerCase();
  else throw new Error(`tokens.css: can't convert ${name}: ${value}`);
  rampHex.set(name, out);
  const m = /^--color-([a-z]+)-(\d+)$/.exec(name);
  if (m) {
    (ramps[m[1]] ??= {})[m[2]] = out;
    (rampSource[m[1]] ??= {})[m[2]] = value;
  } else {
    ramps[name.slice('--color-'.length)] = out;
  }
}

// 2. Semantic tokens: light is the plain :root block, dark the forced-dark block. The
// prefers-color-scheme block must match it (CLAUDE.md: the two dark blocks stay identical).
const lightDecls = decls(block(/(^|\n):root\s*\{/));
const darkDecls = decls(block(/:root\[data-theme='dark'\]\s*\{/));
const mediaDark = decls(block(/:root:not\(\[data-theme='light'\]\)\s*\{/));
if (JSON.stringify([...mediaDark]) !== JSON.stringify([...darkDecls]))
  throw new Error("tokens.css: the prefers-color-scheme dark block and :root[data-theme='dark'] differ; they must stay identical.");

function resolver(scheme) {
  const resolve = (name, seen = []) => {
    if (seen.includes(name)) throw new Error(`tokens.css: var() cycle ${[...seen, name].join(' -> ')}`);
    if (rampHex.has(name)) return rampHex.get(name);
    const value = scheme.get(name) ?? lightDecls.get(name);
    if (value === undefined) throw new Error(`tokens.css: unknown variable ${name}`);
    const v = /^var\((--[\w-]+)\)$/.exec(value);
    return v ? resolve(v[1], [...seen, name]) : value;
  };
  return resolve;
}

const SKIP = new Set(['--shadow']); // a box-shadow, emitted under shadows
function semantic(scheme) {
  const resolve = resolver(scheme);
  const out = {};
  for (const name of lightDecls.keys()) {
    if (SKIP.has(name)) continue;
    const value = resolve(name);
    if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`tokens.css: ${name} resolves to ${value}, not a colour`);
    out[camel(name.slice(2))] = value;
  }
  return out;
}
const colors = { light: semantic(lightDecls), dark: semantic(darkDecls) };

// The Tailwind colour utilities whose name differs from the token (text-ink is --text).
const inlineDecls = decls(block(/@theme inline\s*\{/));
const utilityAliases = {};
for (const [name, value] of inlineDecls) {
  const m = /^--color-([\w-]+)$/.exec(name);
  const v = /^var\(--([\w-]+)\)$/.exec(value);
  if (m && v && m[1] !== v[1]) utilityAliases[camel(m[1])] = camel(v[1]);
}

// 3. Shadows.
function parseShadow(value) {
  if (value === 'none') return null;
  const m = /^(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?\s+([\d.]+)(?:px)?\s+rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/.exec(value);
  if (!m) throw new Error(`tokens.css: can't parse shadow ${value}`);
  const [x, y, blur, r, g, b, a] = m.slice(1).map(Number);
  const color = '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
  return { boxShadow: value, offsetX: x, offsetY: y, blur, color, opacity: a };
}
const shadows = {
  card: { light: parseShadow(lightDecls.get('--shadow')), dark: parseShadow(darkDecls.get('--shadow')) },
  pop: parseShadow(inlineDecls.get('--shadow-pop')),
};

// 4. Type, weights, tracking, radii, fonts (the second @theme static block).
const typeDecls = decls(block(/@theme static\s*\{\s*--font-\*/));
const fontWeights = {};
const tracking = {};
const radii = {};
const fonts = {};
const sizes = new Map();
for (const [name, value] of typeDecls) {
  let m;
  if ((m = /^--font-weight-([\w-]+)$/.exec(name)) && m[1] !== '*') fontWeights[camel(m[1])] = Number(value);
  else if ((m = /^--tracking-([\w-]+)$/.exec(name)) && m[1] !== '*') tracking[camel(m[1])] = em(value);
  else if ((m = /^--radius-([\w-]+)$/.exec(name)) && m[1] !== '*') radii[camel(m[1])] = remPx(value);
  else if ((m = /^--font-(sans|serif|mono)$/.exec(name)))
    fonts[m[1]] = value
      .split(',')
      .map((f) => f.trim().replace(/^var\([\w-]+,\s*/, '').replace(/\)$/, '').replace(/^'(.*)'$/, '$1'))
      .filter(Boolean);
  else if ((m = /^--text-([\w-]+?)(?:--([\w-]+))?$/.exec(name)) && m[1] !== '*') {
    const entry = sizes.get(m[1]) ?? {};
    entry[m[2] ?? 'size'] = value;
    sizes.set(m[1], entry);
  }
}

const wideDecls = decls(block(/@media \(width >= 48rem\)\s*\{/));
const breakpointMd = remPx(/@media \(width >= ([\d.]+rem)\)/.exec(css)[1]);
function typeStyle(entry) {
  const fontSize = remPx(entry.size);
  const style = { fontSize, lineHeight: remPx(entry['line-height']) };
  if (entry['font-weight']) style.fontWeight = Number(entry['font-weight']);
  if (entry['letter-spacing']) style.letterSpacing = Math.round(em(entry['letter-spacing']) * fontSize * 100) / 100;
  return style;
}
const typePhone = {};
const typeWide = {};
for (const [name, entry] of sizes) {
  typePhone[camel(name)] = typeStyle(entry);
  const wide = { ...entry };
  for (const key of ['size', 'line-height', 'font-weight', 'letter-spacing']) {
    const v = wideDecls.get(key === 'size' ? `--text-${name}` : `--text-${name}--${key}`);
    if (v) wide[key] = v;
  }
  typeWide[camel(name)] = typeStyle(wide);
}

// 5. Spacing (the last @theme block): the base unit and the named steps.
const spacingDecls = decls(block(/@theme\s*\{\s*--spacing:/));
const spacing = {};
for (const [name, value] of spacingDecls) {
  const m = /^--spacing(?:-([\w-]+))?$/.exec(name);
  if (m) spacing[m[1] ? camel(m[1]) : 'unit'] = remPx(value);
}

// ---------- output ----------

const json = (v) => JSON.stringify(v, null, 2).replace(/"([A-Za-z_$][\w$]*)":/g, '$1:');
const rampComment = Object.entries(rampSource)
  .map(([ramp, steps]) => `//   ${ramp}: ${Object.entries(steps).map(([s, v]) => `${s} ${v.replace(/^oklch\((.*)\)$/, '$1')}`).join(', ')}`)
  .join('\n');

const out = `// GENERATED by packages/ui/scripts/native-tokens.mjs from src/tokens.css. Do not edit:
// change tokens.css and run \`npm run codegen\` (or \`npm run codegen -w @congress/ui\`).
//
// The design tokens as plain values for React Native (@congress/ui/tokens). Colours are
// sRGB hex converted from tokens.css's OKLCH (CSS Color 4 gamut mapping); sizes are px for
// a 16px root. The web keeps using tokens.css and its Tailwind utilities.
//
// Sources (OKLCH L C H):
${rampComment}

/** The seven 11-step ramps (neutral adds 850) plus white, as sRGB hex. */
export const ramps = ${json(ramps)} as const;

/** Semantic colour tokens (tokens.css --bg, --surface-2, --c-D, ... camelCased), per scheme. */
export const colors = ${json(colors)} as const;

export type ColorScheme = keyof typeof colors;
export type ColorToken = keyof typeof colors.light;
export type Palette = { readonly [K in ColorToken]: string };

/** Tailwind colour utilities named differently from their token: text-ink is colors.*.text. */
export const colorUtilities = ${json(utilityAliases)} as const;

/** Font families: the first entry is the design-system face; the rest are web fallbacks. */
export const fonts = ${json(fonts)} as const;

export const fontWeights = ${json(fontWeights)} as const;

/** Letter spacing in em (multiply by the font size for React Native's px). */
export const tracking = ${json(tracking)} as const;

export type TypeStyle = { fontSize: number; lineHeight: number; fontWeight?: number; letterSpacing?: number };
export type TypeToken = keyof typeof type.phone;

/**
 * The text-* scale in px (16px root): fontSize, lineHeight, and where the token fixes them
 * fontWeight and letterSpacing (px). \`phone\` is below breakpoints.md, \`wide\` at or above it
 * (only the display sizes, heading, body-lg and figure step up).
 */
export const type = {
  phone: ${json(typePhone).replace(/\n/g, '\n  ')},
  wide: ${json(typeWide).replace(/\n/g, '\n  ')},
} as const satisfies Record<'phone' | 'wide', Record<string, TypeStyle>>;

/** Corner radii in px. */
export const radii = ${json(radii)} as const;

/** Spacing in px: \`unit\` is the 4px grid step (p-4 = 4 * unit), the rest are named steps. */
export const spacing = ${json(spacing)} as const;

/** Width breakpoints in px: md (48rem) is the phone/desktop split. */
export const breakpoints = { md: ${breakpointMd} } as const;

export type Shadow = { boxShadow: string; offsetX: number; offsetY: number; blur: number; color: string; opacity: number };

/**
 * Shadows: card (none in dark mode, where --border separates surfaces) and pop (tooltips,
 * menus). boxShadow is the CSS value (React Native's boxShadow style takes it as is); the
 * parts suit shadowOffset/shadowRadius/shadowColor/shadowOpacity and Android elevation.
 */
export const shadows: { card: Record<ColorScheme, Shadow | null>; pop: Shadow } = ${json(shadows)};
`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {
    // missing counts as stale
  }
  if (current !== out) {
    console.error('packages/ui/src/tokens.generated.ts is stale: run `npm run codegen`.');
    process.exit(1);
  }
} else {
  writeFileSync(OUT, out);
}
