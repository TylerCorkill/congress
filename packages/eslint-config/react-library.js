// Flat config for React packages outside Next.js (packages/ui): the same React,
// React Hooks (React 19 purity rules), jsx-a11y, import and TypeScript rules as the
// app, with the Next.js-only rules turned off.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import oldNames from './old-names/index.cjs';

const nextOnly = Object.fromEntries(
  [...nextVitals, ...nextTs]
    .flatMap((c) => Object.keys(c.rules ?? {}))
    .filter((r) => r.startsWith('@next/next/'))
    .map((r) => [r, 'off']),
);

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules: nextOnly },
  oldNames.oldNamesConfig,
  // Config and setup files for Node (Jest configs and presets) are CommonJS.
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  globalIgnores(['dist/**', 'storybook-static/**', 'coverage/**']),
]);
