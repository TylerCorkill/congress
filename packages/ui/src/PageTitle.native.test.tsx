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

  test('only the heading without a sentence', async () => {
    await renderWithStore(<PageTitle title="Treaties" intro="" />);
    expect(screen.getByRole('header', { name: 'Treaties' }).parent!.children).toHaveLength(1);
  });
});
