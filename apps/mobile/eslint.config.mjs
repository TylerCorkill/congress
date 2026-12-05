import { defineConfig } from 'eslint/config';
import reactNative from '@congress/eslint-config/react-native';

export default defineConfig([
  ...reactNative,
  {
    // Jest module factories (`jest.mock(..., () => require(...))`) must load modules lazily.
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'react/display-name': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
]);
