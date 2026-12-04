// Unit tests for @congress/core: plain TypeScript in Node, compiled by SWC (no Babel).
// .cjs because the package is "type": "module". Tests import from '@jest/globals'.
// `npm run test:coverage` adds coverage (V8, no instrumentation) of every source file, tested or
// not, into coverage/ (gitignored): lcov + HTML, and coverage-summary.json for the CI summary.
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } }],
  },
  coverageProvider: 'v8',
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.test.ts', '!src/**/__tests__/**'],
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
};
