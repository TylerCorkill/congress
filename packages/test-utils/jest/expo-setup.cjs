// Setup for the expo preset: mocks for the Expo modules the apps use, on top of jest-expo's own.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Image = (props) => React.createElement(View, { testID: 'expo-image', ...props });
  return { Image };
});

jest.mock('expo-symbols', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { SymbolView: (props) => React.createElement(View, { testID: 'symbol-view', ...props }) };
});

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
  openAuthSessionAsync: jest.fn(async () => ({ type: 'cancel' })),
  dismissBrowser: jest.fn(),
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
  setOptions: jest.fn(),
}));

jest.mock('expo-font', () => ({
  useFonts: jest.fn(() => [true, null]),
  loadAsync: jest.fn(async () => {}),
  isLoaded: jest.fn(() => true),
  isLoading: jest.fn(() => false),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { name: 'Congress', version: '1.0.0', extra: {} }, expoGoConfig: null, manifest: null, appOwnership: null, executionEnvironment: 'bare' },
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
}));

// expo-router: hooks return plain, mutable stubs (import `router`/`useLocalSearchParams` from 'expo-router' and set them per test).
// Virtual: packages/ui runs this setup too, and may not have expo-router installed.
jest.mock('expo-router', () => {
  const React = require('react');
  const { View } = require('react-native');
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
    prefetch: jest.fn(),
  };
  const passthrough = ({ children }) => React.createElement(View, null, children);
  const Stack = Object.assign(passthrough, { Screen: () => null });
  const Tabs = Object.assign(passthrough, { Screen: () => null });
  return {
    router,
    useRouter: jest.fn(() => router),
    useLocalSearchParams: jest.fn(() => ({})),
    useGlobalSearchParams: jest.fn(() => ({})),
    usePathname: jest.fn(() => '/'),
    useSegments: jest.fn(() => []),
    useNavigation: jest.fn(() => ({ setOptions: jest.fn(), goBack: jest.fn() })),
    useFocusEffect: jest.fn(),
    useRootNavigationState: jest.fn(() => ({ key: 'root' })),
    Link: ({ children, href, ...rest }) => React.createElement(View, { accessibilityRole: 'link', href, ...rest }, children),
    Redirect: () => null,
    Stack,
    Tabs,
    Slot: passthrough,
    Drawer: Object.assign(passthrough, { Screen: () => null }),
    ErrorBoundary: () => null,
  };
}, { virtual: true });

// findBy* and waitFor give up after 5 s, not 1 s (see jsdom-setup.cjs).
require('@testing-library/react-native').configure({ asyncUtilTimeout: 5000 });

// React Native's mock window reports a font scale of 2; tests start at the default text size (1), so
// that layouts for large text are only rendered where a test asks for them (Dimensions.set / spy).
const { Dimensions } = require('react-native');
Dimensions.set({ window: { ...Dimensions.get('window'), fontScale: 1 }, screen: { ...Dimensions.get('screen'), fontScale: 1 } });
