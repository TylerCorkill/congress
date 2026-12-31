// Unit tests for @congress/ui. Three projects:
//   node    `src/**/*.test.ts`: the pure helpers (*.types.ts, cx.ts, classes.ts), and `scripts/**/*.test.ts`, SWC
//   web     `src/**/*.test.tsx` (not *.native.test.tsx): React Aria components under jsdom + @testing-library/react
//   native  `src/**/*.native.test.tsx` and `src/native/**/*.test.tsx`: React Native components under jest-expo + @testing-library/react-native
// The Storybook story tests (axe, light and dark) have their own config (jest.storybook.config.cjs).
// `npm run test:coverage` measures all of src/ and scripts/*.ts except stories, generated tokens, type-only files and barrels.
// Output in coverage/ (gitignored): lcov + HTML, and coverage-summary.json for the CI summary.
const node = require('@congress/test-utils/jest/node');
const jsdom = require('@congress/test-utils/jest/jsdom');
const expo = require('@congress/test-utils/jest/expo');
const { global } = require('@congress/test-utils/jest/shared');

// Each file is measured by the projects whose compiler it is written for: SWC (node, web) for the web and
// shared files, Babel (native, jest-expo) for *.native.* and src/native/. Merging V8 coverage of one file
// compiled two ways miscounts its branches and functions.
const NOT_WEB = ['/node_modules/', '\\.native\\.tsx?$', '/src/native/'];
const NOT_NATIVE = ['/node_modules/', '^(?!.*(\\.native\\.tsx?$|/src/native/)).*$'];

/** @type {import('jest').Config} */
module.exports = {
  ...global,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'scripts/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/*.stories.tsx',
    '!src/**/*.test.{ts,tsx}',
    '!scripts/**/*.test.ts',
    '!src/tokens.generated.ts',
    '!src/**/types.check.ts',
    '!src/router.ts',
    '!src/router.native.ts',
    '!src/index.ts',
    '!src/native/index.ts',
    // *.types.ts files with only types (no runtime code to run)
    '!src/Button.types.ts',
    '!src/Checkbox.types.ts',
    '!src/layout.types.ts',
    '!src/ProgressBar.types.ts',
    '!src/RadioGroup.types.ts',
    '!src/SegmentedControl.types.ts',
    '!src/Select.types.ts',
    '!src/StateTileMap.types.ts',
    '!src/PageTitle.types.ts',
    '!src/StatTiles.types.ts',
    '!src/TextField.types.ts',
    '!src/Tooltip.types.ts',
  ],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
  projects: [
    { ...node, displayName: 'node', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.ts', '<rootDir>/scripts/**/*.test.ts'], coveragePathIgnorePatterns: NOT_WEB },
    { ...jsdom, displayName: 'web', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.tsx'], testPathIgnorePatterns: ['/node_modules/', '\\.native\\.test\\.tsx$', '<rootDir>/src/native/'], coveragePathIgnorePatterns: NOT_WEB },
    { ...expo, displayName: 'native', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.native.test.tsx', '<rootDir>/src/native/**/*.test.tsx'], coveragePathIgnorePatterns: NOT_NATIVE },
  ],
};
