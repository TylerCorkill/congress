import { defineConfig } from 'eslint/config';
import reactLibrary from '@congress/eslint-config/react-library';
import reactNative from '@congress/eslint-config/react-native';

// Web files (React Aria, DOM) get the react-library rules and may not import React
// Native; native files (*.native.tsx, src/native) get the react-native rules, which ban
// React Aria and react-dom. Shared files (*.types.ts, cx.ts, classes.ts) are checked as web
// code, so they can't pull in either platform.
const NATIVE = ['src/**/*.native.ts', 'src/**/*.native.tsx', 'src/**/*.native.test.tsx', 'src/native/**'];

export default defineConfig([
  {
    ignores: NATIVE,
    extends: [reactLibrary],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react-native', message: 'React Native goes in a *.native.tsx file.' },
            { name: 'expo-image', message: 'Native only: Avatar.native.tsx.' },
            { name: 'react-native-safe-area-context', message: 'Native only.' },
          ],
        },
      ],
    },
  },
  { files: NATIVE, extends: [reactNative] },
]);
