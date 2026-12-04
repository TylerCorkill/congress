// Unit tests for @congress/core: plain TypeScript in Node, compiled by SWC (no Babel).
// .cjs because the package is "type": "module". Tests import from '@jest/globals'.
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } }],
  },
};
