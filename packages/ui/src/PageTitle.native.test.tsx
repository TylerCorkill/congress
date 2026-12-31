import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { PageTitle } from './PageTitle.native';

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });
afterEach(() => setWindow(750));

describe('PageTitle', () => {
  test.each([
    [390, 14],
    [750, 16],
    [1200, 18],
  ])('at %i points the sentence sits %i under the heading', async (width, gap) => {
    setWindow(width);
    await renderWithStore(<PageTitle title="Nominations" intro="Who the President has named." />);
    const heading = screen.getByRole('header', { name: 'Nominations' });
    expect(StyleSheet.flatten(heading.parent!.props.style)).toMatchObject({ gap });
    expect(screen.getByText('Who the President has named.')).toBeTruthy();
  });

  test.each([
    // width, text size, the title's size (null: its own, scaled as any text)
    [320, 1, 37],
    [320, 2, 37],
    [411, 2, null],
    [360, 2, 42],
    [411, 1, null],
    [750, 2, null],
  ])('at %i points and text size %i a long word still fits its line', async (width, fontScale, size) => {
    Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
    await renderWithStore(<PageTitle title="Senate communications" />);
    const heading = screen.getByRole('header', { name: 'Senate communications' });
    const style = StyleSheet.flatten(heading.props.style);
    if (size === null) expect(style.fontSize).toBeGreaterThan(40);
    else {
      expect(style.fontSize).toBe(size);
      expect(heading.props.maxFontSizeMultiplier).toBe(1);
    }
  });

  test('only the heading without a sentence', async () => {
    await renderWithStore(<PageTitle title="Treaties" intro="" />);
    expect(screen.getByRole('header', { name: 'Treaties' }).parent!.children).toHaveLength(1);
  });
});
