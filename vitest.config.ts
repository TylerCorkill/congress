import { defineConfig } from 'vitest/config';
import { coverage } from './vitest.shared';

// Every Vitest project in the repo, for `npx vitest` at the root (one run, one coverage
// report in ./coverage). `npm test` runs each package's own config through turbo instead.
// To add a project: give the package a vitest.config.ts with a `name` (see
// packages/core/vitest.config.ts), list its directory here and add its sources to include.
export default defineConfig({
  test: {
    projects: ['packages/core'],
    coverage: coverage(['packages/core/src/**/*.{ts,tsx}']),
  },
});
