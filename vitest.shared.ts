import type { CoverageOptions } from 'vitest/node';

// Coverage settings every Vitest project shares. Why each exclude is left out is in
// coverage-excludes.md; keep the two in step.
export const COVERAGE_EXCLUDE = [
  '**/*.generated.ts',
  '**/*.stories.tsx',
  '**/.storybook/**',
  '**/*.test.{ts,tsx}',
  '**/*.d.ts',
  '**/types.check.ts',
  '**/vitest.config.ts',
  'apps/mobile/src/dev/**',
  'apps/mobile/app/**/dev/**',
  'apps/web/app/**/page.tsx',
  'apps/web/app/**/layout.tsx',
];

/** Coverage over `include` (globs relative to the config's root), reported to ./coverage. */
export const coverage = (include: string[]): CoverageOptions => ({
  provider: 'v8',
  include,
  exclude: COVERAGE_EXCLUDE,
  reporter: ['text-summary', 'html', 'lcov', 'json-summary'],
  reportsDirectory: 'coverage',
});
