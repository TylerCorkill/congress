// Preset for plain TypeScript tests in Node (compiled by SWC). Use as one project:
//   const node = require('@congress/test-utils/jest/node');
//   projects: [{ ...node, displayName: 'node', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.ts'] }]
// Coverage settings that Jest only reads at the top level are in `require('@congress/test-utils/jest/shared').global`.
const { swcTransform, tzSetup } = require('./shared.cjs');

module.exports = {
  testEnvironment: 'node',
  setupFiles: [tzSetup],
  transform: swcTransform,
};
