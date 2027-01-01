import { resolveColor as resolve } from '@congress/ui/native';
import type { Palette } from '@congress/ui/tokens';

// Chart colours arrive as the web's CSS custom properties (`var(--mark)`, `var(--scale-3)`,
// see @congress/core/charts/scene): @congress/ui/native resolves them for the current
// scheme. Anything else (a hex, 'transparent', nothing) passes through.
export const resolveColor = (c: string | undefined, palette: Palette): string | undefined => (c ? resolve(c, palette) : c);
