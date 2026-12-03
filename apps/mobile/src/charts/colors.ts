import { ramps, type Palette } from '@congress/ui/tokens';

// Chart colours arrive as the web's CSS custom properties (`var(--c-D)`, `var(--surface-2)`,
// `var(--color-blue-300)`, see @congress/core/charts/scene). Resolve them against the
// generated tokens for the current scheme: a semantic token is the palette key with the
// dashes camel-cased (--c-other → cOther, --surface-2 → surface2), a ramp step is
// --color-<ramp>-<step>. Anything else (a hex, 'transparent') passes through.

type Ramp = Exclude<keyof typeof ramps, 'white'>;

export function resolveColor(c: string | undefined, palette: Palette): string | undefined {
  if (!c) return c;
  const m = /^var\(--([\w-]+)\)$/.exec(c.trim());
  if (!m) return c;
  const name = m[1];
  if (name === 'color-white') return ramps.white;
  const ramp = /^color-([a-z]+)-(\d+)$/.exec(name);
  if (ramp) {
    const steps = ramps[ramp[1] as Ramp] as Record<string, string> | undefined;
    return steps?.[ramp[2]] ?? c;
  }
  const key = name.replace(/-(\w)/g, (_, ch: string) => ch.toUpperCase()) as keyof Palette;
  return palette[key] ?? c;
}
