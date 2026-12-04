import { defineConfig } from 'vitest/config';
import { coverage } from '../../vitest.shared';

// @congress/core: pure logic and hooks, so Node. A hook test can opt into the DOM with a
// `// @vitest-environment jsdom` comment at the top of its file.
export default defineConfig({
  test: {
    name: 'core',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: coverage(['src/**/*.{ts,tsx}']),
  },
});
