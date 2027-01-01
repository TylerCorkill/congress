// The work behind native-tokens.mjs: the text of src/tokens.css in, the text of
// src/tokens.generated.ts out. No file access, so Jest can test it (it can't import an
// .mjs file here). Node strips the types when native-tokens.mjs imports it, so only
// erasable TypeScript syntax (no enums, namespaces or parameter properties).

const REM = 16;
/** The desktop text step's breakpoint while tokens.css has no block for it. */
const DESKTOP_DEFAULT = 1100;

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

// Semantic tokens: light is the plain :root block, dark the forced-dark block. The
// prefers-color-scheme block must match it (CLAUDE.md: the two dark blocks stay identical).
function parseColors(css: string) {
  const light = decls(block(css, /(^|\n):root\s*\{/));
  const dark = decls(block(css, /:root\[data-theme='dark'\]\s*\{/));
  const mediaDark = decls(block(css, /:root:not\(\[data-theme='light'\]\)\s*\{/));
  if (JSON.stringify([...mediaDark]) !== JSON.stringify([...dark]))
    throw new Error("tokens.css: the prefers-color-scheme dark block and :root[data-theme='dark'] differ; they must stay identical.");

  const semantic = (scheme: Decls) => {
    const out: Record<string, string> = {};
    for (const name of light.keys()) {
      const value = follow((n) => scheme.get(n) ?? light.get(n), name);
      if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`tokens.css: ${name} resolves to ${value}, not a colour`);
      out[camel(name.slice(2))] = value;
    }
    return out;
  };
  return { light: semantic(light), dark: semantic(dark) };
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
  const colors = parseColors(css);

  // The Tailwind colour utilities whose name differs from the token (text-ink is --text).
  const inline = decls(block(css, /@theme inline\s*\{/));
  const utilityAliases: Record<string, string> = {};
  for (const [name, value] of inline) {
    const m = /^--color-([\w-]+)$/.exec(name);
    const v = /^var\(--([\w-]+)\)$/.exec(value);
    if (m && v && m[1] !== v[1]) utilityAliases[camel(m[1])] = camel(v[1]);
  }

  // Type, weights, fonts (the @theme static block that starts with --font-*).
  const theme = decls(block(css, /@theme static\s*\{\s*--font-\*/));
  const fontWeights: Record<string, number> = {};
  const fonts: Record<string, string[]> = {};
  const names = new Set<string>();
  for (const [name, value] of theme) {
    let m;
    if ((m = /^--font-weight-([\w-]+)$/.exec(name))) fontWeights[camel(m[1])] = Number(value);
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

  return { colors, utilityAliases, fonts, fontWeights, spacing, type, breakpoints };
}

// ---------- output ----------

const json = (v: unknown) => JSON.stringify(v, null, 2).replace(/"([A-Za-z_$][\w$]*)":/g, '$1:');

/** The text of tokens.generated.ts for these tokens. */
export function render(t: ReturnType<typeof parseTokens>): string {
  const scale = (s: Record<string, TypeStyle>) => json(s).replace(/\n/g, '\n  ');

  return `// GENERATED by packages/ui/scripts/native-tokens.mjs from src/tokens.css. Do not edit:
// change tokens.css and run \`npm run codegen\` (or \`npm run codegen -w @congress/ui\`).
//
// The design tokens as plain values for React Native (@congress/ui/tokens): colours in sRGB
// hex, sizes in px for a 16px root. The web keeps using tokens.css and its Tailwind utilities.

/** Semantic colour tokens (tokens.css --bg, --on-button, --scale-1, ... camelCased), per scheme. */
export const colors = ${json(t.colors)} as const;

export type ColorScheme = keyof typeof colors;
export type ColorToken = keyof typeof colors.light;
export type Palette = { readonly [K in ColorToken]: string };

/** Tailwind colour utilities named differently from their token: text-ink is colors.*.text. */
export const colorUtilities = ${json(t.utilityAliases)} as const;

/** Font families: the first entry is the design-system face; the rest are web fallbacks. */
export const fonts = ${json(t.fonts)} as const;

export const fontWeights = ${json(t.fontWeights)} as const;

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

/** Spacing in px: \`unit\` is the 4px grid step (p-4 = 4 * unit), the rest are named steps. */
export const spacing = ${json(t.spacing)} as const;

/**
 * Width breakpoints in px: \`tablet\` and \`desktop\` step the type scale; md (48rem) is the
 * phone/desktop layout split.
 */
export const breakpoints = { tablet: ${t.breakpoints.tablet}, md: ${t.breakpoints.md}, desktop: ${t.breakpoints.desktop} } as const;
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
