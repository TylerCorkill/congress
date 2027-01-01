// Flat config for Next.js apps: Next core-web-vitals + TypeScript rules.
// Ignore patterns resolve against the importing config's directory.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import oldNames from './old-names/index.cjs';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  oldNames.oldNamesConfig,
  {
    rules: {
      // Member photos come from an external host with no fixed sizes; plain <img> is intended.
      '@next/next/no-img-element': 'off',
    },
  },
  // Config files for Node (Jest configs) are CommonJS.
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  globalIgnores(['coverage/**', '.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);
