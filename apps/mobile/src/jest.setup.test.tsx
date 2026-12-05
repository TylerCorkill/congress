// Smoke test for the expo preset: the Expo module mocks (@congress/test-utils/jest/expo-setup.cjs), the `~/` alias and
// the store/navigator render helper.
import { describe, expect, test } from '@jest/globals';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { useTheme } from '~/theme';

function Probe() {
  const theme = useTheme();
  return <Text>{`bg ${theme.colors.bg}`}</Text>;
}

describe('jest expo preset', () => {
  test('renders inside a store, with the module mocks in place', async () => {
    await renderWithStore(
      <SafeAreaProvider>
        <Probe />
        <Image source={{ uri: 'https://example.com/a.png' }} />
      </SafeAreaProvider>,
    );
    expect(screen.getByText(/^bg #/)).toBeTruthy();
    expect(screen.getByTestId('expo-image')).toBeTruthy();
    expect(Constants.expoConfig?.name).toBe('Congress');
    expect(useLocalSearchParams()).toEqual({});
    router.push('/x');
    expect(router.push).toHaveBeenCalledWith('/x');
    await SplashScreen.hideAsync();
    await WebBrowser.openBrowserAsync('https://example.com');
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalled();
  });
});
