import { defineConfig } from 'vitest/config';
import { coverage } from '../../vitest.shared';

// Dates and numbers in format.ts and the chart scenes are formatted for the default locale
// and time zone; pin both so results (and snapshots) are the same on every machine. Set
// here, before Vitest forks its workers, so they inherit them.
process.env.TZ = 'UTC';
process.env.LANG = 'en_US.UTF-8';
process.env.LC_ALL = 'en_US.UTF-8';

// Files that hold React hooks (the store, the view-models and the browse modules that load
// data). Their tests are #47's, which removes entries here as it covers them; everything
// else in src is pure logic and held to the thresholds below (browse/rows.ts is in scope
// though its one hook, useRowDetails, waits for #47). Pure helpers in the files below are
// tested already (browse/details.test.ts), they just don't count yet.
const HOOKS = [
  'src/store/**',
  'src/views/**',
  'src/nav.ts',
  'src/fetching.ts',
  'src/browse/amendment.ts',
  'src/browse/collection.ts',
  'src/browse/committees.ts',
  'src/browse/communication.ts',
  'src/browse/details.ts',
  'src/browse/records.ts',
  'src/browse/senate.ts',
  'src/browse/viz.ts',
];

const base = coverage(['src/**/*.{ts,tsx}']);

// @congress/core: pure logic and hooks, so Node. A hook test can opt into the DOM with a
// `// @vitest-environment jsdom` comment at the top of its file.
export default defineConfig({
  test: {
    name: 'core',
    environment: 'node',
    // Workers are forked processes, so they inherit the TZ and locale set above.
    pool: 'forks',
    include: ['src/**/*.test.ts'],
    coverage: {
      ...base,
      // src/testing: test helpers (recorded fixtures), not app code.
      exclude: [...(base.exclude ?? []), 'src/testing/**', ...HOOKS],
      // What the pure files reach (#44), rounded down; only ever raised (#51).
      thresholds: { lines: 99, branches: 98, functions: 99, statements: 99 },
    },
  },
});
