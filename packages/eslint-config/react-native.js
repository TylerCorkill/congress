// Flat config for React Native apps (apps/mobile): the react-library rules (React, React
// Hooks with the React 19 purity rules, import, TypeScript) without the DOM-only ones
// (jsx-a11y reads DOM elements and next/image's alt; React Native's accessibility props
// are different), plus import bans for web-only code.
import { defineConfig, globalIgnores } from 'eslint/config';
import reactLibrary from './react-library.js';

const a11yOff = Object.fromEntries(
  reactLibrary
    .flatMap((c) => Object.keys(c.rules ?? {}))
    .filter((r) => r.startsWith('jsx-a11y/'))
    .map((r) => [r, 'off']),
);

export default defineConfig([
  ...reactLibrary,
  { rules: a11yOff },
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react-dom', message: 'react-dom is web-only.' },
            { name: 'react-aria-components', message: 'React Aria is web-only: use React Native components.' },
          ],
          patterns: [
            { group: ['next', 'next/*'], message: 'Next.js is web-only.' },
            { group: ['react-dom/*'], message: 'react-dom is web-only.' },
          ],
        },
      ],
    },
  },
  // Metro and Babel configs are CommonJS, loaded by Node.
  { files: ['**/*.config.js', '**/*.config.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  globalIgnores(['.expo/**', 'android/**', 'ios/**', 'dist/**', 'web-build/**', 'expo-env.d.ts']),
]);
