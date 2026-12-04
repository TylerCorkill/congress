// Unit tests for @congress/ui's pure helpers (*.types.ts), in Node, compiled by SWC.
// The Storybook story tests have their own config (jest.storybook.config.cjs).
// `npm run test:coverage` adds coverage (V8) of what these tests are for, the shared *.types.ts
// helpers, tested or not; the components themselves are exercised by the story tests instead.
// Output in coverage/ (gitignored): lcov + HTML, and coverage-summary.json for the CI summary.
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } }],
  },
  coverageProvider: 'v8',
  collectCoverageFrom: ['src/**/*.types.ts'],
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
};
