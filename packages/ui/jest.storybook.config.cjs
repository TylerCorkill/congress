// Story tests: every story in the built Storybook (storybook-static/) must render without
// an error and pass axe, in light and dark (.storybook/stories.test.ts). @storybook/test-runner
// would do this but doesn't support Storybook 11 yet, so this is the same idea with Jest +
// Playwright. Build and serve Storybook first (see `npm run test-storybook` in CLAUDE.md).
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/.storybook/stories.test.ts'],
  testTimeout: 30_000,
  transform: {
    '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript' } } }],
  },
};
