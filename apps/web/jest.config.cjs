// Unit tests for @congress/web. Two projects, both compiled by SWC (presets in @congress/test-utils):
//   jsdom: pages, views, shell, charts, lib/ (@testing-library/react); `@/` resolves to this folder.
//          jest.setup.tsx mocks next/navigation, next/link, next/form, next/font/google, next/script
//          and next/server.
//   node:  the server code behind the Route Handlers (lib/server/, app/api/, app/.well-known/).
// Coverage excludes ambient types, the server tests' helpers and config that has nothing to run.
const path = require('node:path');
const jsdom = require('@congress/test-utils/jest/jsdom');
const node = require('@congress/test-utils/jest/node');
const { global } = require('@congress/test-utils/jest/shared');

const moduleNameMapper = { ...jsdom.moduleNameMapper, '^@/(.*)$': '<rootDir>/$1' };
const server = ['<rootDir>/lib/server/**/*.test.ts', '<rootDir>/app/api/**/*.test.ts', '<rootDir>/app/.well-known/**/*.test.ts'];

/** @type {import('jest').Config} */
module.exports = {
  ...global,
  collectCoverageFrom: [
    'app/**/*.{ts,tsx}',
    'app/.well-known/**/*.ts',
    'components/**/*.{ts,tsx}',
    'lib/**/*.{ts,tsx}',
    'next.config.ts',
    '!**/*.test.{ts,tsx}',
    '!**/*.d.ts',
    '!lib/server/testkit.ts',
  ],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
  projects: [
    {
      ...jsdom,
      displayName: 'jsdom',
      rootDir: __dirname,
      testMatch: ['<rootDir>/{app,components,lib}/**/*.test.{ts,tsx}', '<rootDir>/next.config.test.ts'],
      testPathIgnorePatterns: ['/node_modules/', ...server.map((g) => g.replace('<rootDir>', '').replace('/**/*.test.ts', '/'))],
      setupFilesAfterEnv: [...jsdom.setupFilesAfterEnv, path.join(__dirname, 'jest.setup.tsx')],
      moduleNameMapper,
    },
    { ...node, displayName: 'node', rootDir: __dirname, testMatch: server, moduleNameMapper },
  ],
};
