// Flat config for @congress/core: the react-library rules plus the platform rules that
// keep it shareable between the Next.js app and the React Native app. No Next.js, no
// react-dom, no UI libraries, no app aliases (@/), and no browser-only globals: core may
// use fetch, AbortController, URL and timers (React Native has them), nothing from the DOM.
import { defineConfig } from 'eslint/config';
import reactLibrary from './react-library.js';

const BROWSER_ONLY = [
  'window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'DOMParser', 'DOMException',
  'HTMLElement', 'Element', 'Node', 'getComputedStyle', 'matchMedia', 'requestAnimationFrame', 'ResizeObserver', 'IntersectionObserver',
];

export default defineConfig([
  ...reactLibrary,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react-dom', message: 'react-dom is web-only: keep it in apps/web.' },
            { name: 'react-aria-components', message: 'core holds logic and hooks only: render in @congress/ui or the apps.' },
            { name: '@congress/ui', message: 'core holds logic and hooks only: render in the apps.' },
          ],
          patterns: [
            { group: ['next', 'next/*'], message: 'core must not import Next.js: inject what it needs (see @congress/core/nav).' },
            { group: ['react-dom/*'], message: 'react-dom is web-only: keep it in apps/web.' },
            { group: ['@/*'], message: 'core must not import from an app.' },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...BROWSER_ONLY.map((name) => ({ name, message: `${name} is browser-only; @congress/core also runs on React Native.` }))],
    },
  },
  // Tests run in jsdom (*.test.tsx) and may use react-dom, @testing-library/* and DOM globals; the
  // production code keeps the bans above. The other bans (next, react-aria-components, @congress/ui, `@/`) stay.
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react-aria-components', message: 'core holds logic and hooks only: render in @congress/ui or the apps.' },
            { name: '@congress/ui', message: 'core holds logic and hooks only: render in the apps.' },
          ],
          patterns: [
            { group: ['next', 'next/*'], message: 'core must not import Next.js: inject what it needs (see @congress/core/nav).' },
            { group: ['@/*'], message: 'core must not import from an app.' },
          ],
        },
      ],
      'no-restricted-globals': 'off',
    },
  },
]);
