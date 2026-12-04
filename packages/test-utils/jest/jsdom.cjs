// Preset for React DOM tests (SWC + jest-environment-jsdom). Use as one project:
//   const jsdom = require('@congress/test-utils/jest/jsdom');
//   projects: [{ ...jsdom, displayName: 'jsdom', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.test.tsx'] }]
// Extend the mapper with `moduleNameMapper: { ...jsdom.moduleNameMapper, '^@/(.*)$': '<rootDir>/$1' }`.
const path = require('node:path');
const { swcTransform, tzSetup } = require('./shared.cjs');

module.exports = {
  testEnvironment: path.join(__dirname, 'jsdom-env.cjs'),
  setupFiles: [tzSetup],
  setupFilesAfterEnv: [path.join(__dirname, 'jsdom-setup.cjs')],
  transform: swcTransform,
  moduleNameMapper: {
    '\\.css$': path.join(__dirname, 'style-stub.cjs'),
  },
};
