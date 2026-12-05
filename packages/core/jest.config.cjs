// Unit tests for @congress/core. Two projects: pure TypeScript in Node (`*.test.ts`) and the
// store / view-model hooks under jsdom (`*.test.tsx`, @testing-library/react), both compiled by
// SWC (presets in @congress/test-utils). .cjs because the package is "type": "module".
// Tests import from '@jest/globals'. `npm run test:coverage` adds V8 coverage of every source
// file, tested or not, into coverage/ (gitignored): lcov + HTML, and coverage-summary.json for
// the CI summary. Excluded: ui.ts and store/index.ts (type-only / re-export barrels).
const node = require('@congress/test-utils/jest/node');
const jsdom = require('@congress/test-utils/jest/jsdom');
const { global } = require('@congress/test-utils/jest/shared');

/** @type {import('jest').Config} */
module.exports = {
  ...global,
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/ui.ts', '!src/store/index.ts', '!src/**/*.test.{ts,tsx}', '!src/**/__tests__/**'],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
  projects: [
    { ...node, displayName: 'node', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.ts'] },
    { ...jsdom, displayName: 'jsdom', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.tsx'] },
  ],
};
