// Generates src/tokens.generated.ts (exported as @congress/ui/tokens) from src/tokens.css,
// which stays the single source of truth. React Native has no CSS variables and its
// support for oklch() varies by version, so the native app reads plain values from here:
//
// - colors.light / colors.dark: the semantic tokens (--bg, --accent, ...) resolved through
//   var() to hex, camelCased (on-button -> onButton);
// - type: the text-* scale in px for a 16px root, for phones, tablets and desktops (the
//   @media (width >= ...) blocks; unitless line heights and var() aliases resolved per step);
// - fontWeights, spacing (px), breakpoints, fonts.
//
// The work is in tokensFromCss.ts (tested by Jest); this file only reads and writes.
// Run by `npm run codegen` (turbo `codegen` task of @congress/ui), or directly:
// `node packages/ui/scripts/native-tokens.mjs` (add --check to fail when the file is stale).

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from './tokensFromCss.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'src/tokens.generated.ts');

const ok = generate(readFileSync(join(root, 'src/tokens.css'), 'utf8'), process.argv.includes('--check'), {
  read: () => readFileSync(OUT, 'utf8'),
  write: (text) => writeFileSync(OUT, text),
});
if (!ok) {
  console.error('packages/ui/src/tokens.generated.ts is stale: run `npm run codegen`.');
  process.exit(1);
}
