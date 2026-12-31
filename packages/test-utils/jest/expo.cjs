// Preset for React Native tests (jest-expo/ios; Babel with babel-preset-expo, no babel config needed).
//   const expo = require('@congress/test-utils/jest/expo');
//   projects: [{ ...expo, displayName: 'expo', rootDir: __dirname, testMatch: ['<rootDir>/src/**/*.native.test.tsx'] }]
// jest-expo's preset mocks the usual Expo modules; expo-setup.cjs adds expo-router, expo-image, expo-symbols,
// expo-web-browser, expo-splash-screen, expo-font, expo-constants and the safe-area mock.
// Add your own aliases (`~/`) to moduleNameMapper by spreading expo.moduleNameMapper first.
const path = require('node:path');
const { tzSetup } = require('./shared.cjs');

module.exports = {
  // npm may install a package inside the workspace that uses it instead of at the root (it depends on the lockfile), so
  // the preset is found from here, not from the package under test, and expo-setup.cjs's mocks also look in that
  // package's own node_modules (expo-router is only a dependency of the mobile app).
  preset: require.resolve('jest-expo/ios/jest-preset'),
  modulePaths: ['<rootDir>/node_modules'],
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
