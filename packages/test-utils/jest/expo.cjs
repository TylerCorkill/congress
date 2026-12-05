// Preset for React Native tests (jest-expo/ios; Babel with babel-preset-expo, no babel config needed).
//   const expo = require('@congress/test-utils/jest/expo');
//   projects: [{ ...expo, displayName: 'expo', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.native.test.tsx'] }]
// jest-expo's preset mocks the usual Expo modules; expo-setup.cjs adds expo-router, expo-image, expo-symbols,
// expo-web-browser, expo-splash-screen, expo-font, expo-constants and the safe-area mock.
// Add your own aliases (`~/`) to moduleNameMapper by spreading expo.moduleNameMapper first.
const path = require('node:path');
const { tzSetup } = require('./shared.cjs');

module.exports = {
  preset: 'jest-expo/ios',
  setupFiles: [tzSetup],
  setupFilesAfterEnv: [path.join(__dirname, 'expo-setup.cjs')],
  // jest-expo's list plus the Redux packages: under the `react-native` export condition they resolve to ESM-only builds.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|react-redux|@reduxjs|redux|redux-thunk|reselect|immer))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  moduleNameMapper: {
    '\\.(ttf|otf|png|jpg|jpeg|gif|webp)$': path.join(__dirname, 'file-stub.cjs'),
  },
};
