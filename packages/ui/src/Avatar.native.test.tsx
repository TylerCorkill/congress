import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { Avatar, initials } from './Avatar.native';

const HID = { includeHiddenElements: true };

describe('Avatar', () => {
  test('a photo through expo-image, sized and hidden from screen readers', async () => {
    await render(<Avatar url="https://x/y.jpg" name="Rep. Jane Doe" />);
    const img = screen.getByTestId('expo-image', HID);
    expect(img.props.source).toEqual({ uri: 'https://x/y.jpg' });
    expect(img.props.cachePolicy).toBe('memory-disk');
    expect(img.props.recyclingKey).toBe('https://x/y.jpg');
    expect(img.props.accessible).toBe(false);
    expect(img.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(StyleSheet.flatten(img.props.style)).toMatchObject({ width: 52, height: 52, borderRadius: 26 });
  });

  test('lg is 96', async () => {
    await render(<Avatar url="u" size="lg" />);
    expect(StyleSheet.flatten(screen.getByTestId('expo-image', HID).props.style).width).toBe(96);
  });

  test('without a photo: initials in a hidden circle', async () => {
    await render(<Avatar name="Sen. Maria Cantwell" />);
    expect(screen.queryByTestId('expo-image', HID)).toBeNull();
    expect(screen.getByText('MC', { includeHiddenElements: true })).toBeTruthy();
  });

  test('a failed photo falls back to initials, and a new url tries again', async () => {
    const { rerender } = await render(<Avatar url="bad" name="John Smith" />);
    await fireEvent(screen.getByTestId('expo-image', HID), 'error');
    expect(screen.queryByTestId('expo-image', HID)).toBeNull();
    expect(screen.getByText('JS', { includeHiddenElements: true })).toBeTruthy();
    await rerender(<Avatar url="good" name="John Smith" />);
    expect(screen.getByTestId('expo-image', HID).props.source).toEqual({ uri: 'good' });
  });

  test('re-exports initials', () => {
    expect(initials('Rep. Ann Lee')).toBe('AL');
  });
});
