// Settings every preset shares. Tests run in UTC so date formatting is the same everywhere.
process.env.TZ = 'UTC';

const path = require('node:path');

/** SWC for TypeScript and TSX (no Babel), as in the original packages/core config. */
const swcTransform = {
  '^.+\\.tsx?$': ['@swc/jest', { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } }],
};

/**
 * Options Jest only honours at the top level (not inside `projects[]`): spread into the
 * package's jest.config.cjs next to its own collectCoverageFrom:
 *   module.exports = { ...global, collectCoverageFrom: [...], coverageThreshold: {...}, projects: [...] }
 */
const global = {
  // Top level only (Jest ignores it inside projects[]). The RN suites are slow when turbo runs every
  // package at once, and the 5 s default flakes there.
  testTimeout: 30000,
  coverageProvider: 'v8',
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
};

/** Sets TZ in each test worker too (the config file's env change reaches workers; this makes it certain). */
const tzSetup = path.join(__dirname, 'tz.cjs');

module.exports = { swcTransform, global, tzSetup };
