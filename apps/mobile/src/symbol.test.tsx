import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Platform, useWindowDimensions } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Icon } from './symbol';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const window = jest.mocked(useWindowDimensions);
const os = Platform.OS;

describe('Icon', () => {
  afterEach(() => {
    Platform.OS = os;
  });

  test.each([
    ['ios', 22],
    ['android', 11],
  ] as const)('keeps its size at twice the font size on %s', async (platform, glyph) => {
    Platform.OS = platform;
    window.mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 2 });
    await render(<Icon name={{ ios: 'magnifyingglass', android: 'search' }} size={22} />);
    expect(screen.getByTestId('symbol-view').props).toMatchObject({ size: glyph, style: { width: 22, height: 22 } });
  });
});
