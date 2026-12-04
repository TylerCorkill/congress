// Unit tests for @congress/web (pages, views, shell, charts, lib/): jsdom + @testing-library/react,
// compiled by SWC (preset in @congress/test-utils). `@/` resolves to this folder. jest.setup.tsx mocks
// next/navigation, next/link, next/form, next/font/google and next/server.
// Coverage excludes the Go route handlers (not TS), ambient types and config that has nothing to run.
const path = require('node:path');
const jsdom = require('@congress/test-utils/jest/jsdom');
const { global } = require('@congress/test-utils/jest/shared');

/** @type {import('jest').Config} */
module.exports = {
  ...jsdom,
  ...global,
  rootDir: __dirname,
  testMatch: ['<rootDir>/{app,components,lib}/**/*.test.{ts,tsx}', '<rootDir>/next.config.test.ts'],
  passWithNoTests: true,
  setupFilesAfterEnv: [...jsdom.setupFilesAfterEnv, path.join(__dirname, 'jest.setup.tsx')],
  moduleNameMapper: { ...jsdom.moduleNameMapper, '^@/(.*)$': '<rootDir>/$1' },
  collectCoverageFrom: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', 'lib/**/*.{ts,tsx}', 'next.config.ts', '!**/*.test.{ts,tsx}', '!**/*.d.ts'],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
};
