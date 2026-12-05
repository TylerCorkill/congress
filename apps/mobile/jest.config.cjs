// Unit tests for @congress/mobile. Two projects:
//   node  `*.node.test.ts`: app.config.ts (plain Node, SWC)
//   expo  every other test in src/ and __tests__/ (route tests live in __tests__/app/: Expo Router bundles every file under app/): React Native under jest-expo + @testing-library/react-native
// `~/` is src/ (as in tsconfig.json and Metro). Coverage: src/, app/ and app.config.ts.
const node = require('@congress/test-utils/jest/node');
const expo = require('@congress/test-utils/jest/expo');
const { global } = require('@congress/test-utils/jest/shared');

// app.config.ts is measured by the node project only; src/ and app/ by the expo project only.
const NOT_NODE = ['/node_modules/', '^(?!.*/app\\.config\\.ts$).*$'];
const NOT_EXPO = ['/node_modules/', '/app\\.config\\.ts$'];

/** @type {import('jest').Config} */
module.exports = {
  ...global,
  collectCoverageFrom: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', 'app.config.ts', '!**/*.test.{ts,tsx}', '!**/*.d.ts'],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
  projects: [
    { ...node, displayName: 'node', rootDir: __dirname, testMatch: ['<rootDir>/**/*.node.test.ts'], testPathIgnorePatterns: ['/node_modules/'], coveragePathIgnorePatterns: NOT_NODE },
    {
      ...expo,
      displayName: 'expo',
      rootDir: __dirname,
      coveragePathIgnorePatterns: NOT_EXPO,
      setupFilesAfterEnv: [...expo.setupFilesAfterEnv, '<rootDir>/jest.setup.cjs'],
      testMatch: ['<rootDir>/{src,__tests__}/**/*.test.{ts,tsx}'],
      testPathIgnorePatterns: ['/node_modules/', '\\.node\\.test\\.ts$'],
      moduleNameMapper: { ...expo.moduleNameMapper, '^~/(.*)$': '<rootDir>/src/$1' },
    },
  ],
};
