// Unit tests for @congress/api (the hand-written parts: emptyApi.ts). Node, compiled by SWC.
// Excluded from coverage: the generated endpoints and the type-only api-types.ts.
const node = require('@congress/test-utils/jest/node');
const { global } = require('@congress/test-utils/jest/shared');

/** @type {import('jest').Config} */
module.exports = {
  ...node,
  ...global,
  rootDir: __dirname,
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  passWithNoTests: true,
  collectCoverageFrom: ['src/**/*.ts', '!src/congressApi.generated.ts', '!src/api-types.ts', '!src/**/*.test.ts'],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
};
