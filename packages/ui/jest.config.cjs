// Unit tests for @congress/ui's pure helpers (*.types.ts), in Node, compiled by SWC.
// The Storybook story tests have their own config (jest.storybook.config.cjs).
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } }],
  },
};
