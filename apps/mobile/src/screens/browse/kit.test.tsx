import { Text as RNText } from 'react-native';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { useGo } from './kit';

afterEach(() => {
  jest.clearAllMocks();
});

function Go({ href }: { href?: string | null }) {
  const go = useGo();
  return <RNText onPress={() => go(href)}>go</RNText>;
}

describe('useGo', () => {
  test('an app path goes through the navigator, a URL opens in the browser, nothing does nothing', async () => {
    const { navigator } = await renderWithStore(<Go href="/bill/119/hr/1" />);
    await fireEvent.press(screen.getByText('go'));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1');
    await renderWithStore(<Go href="https://example.com/x" />);
    await fireEvent.press(screen.getByText('go'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/x');
    await renderWithStore(<Go href={null} />);
    await fireEvent.press(screen.getByText('go'));
    expect(navigator.push).toHaveBeenCalledTimes(1);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
  });
});
