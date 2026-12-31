import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { fireEvent, render, renderWithStore, screen } from '@congress/test-utils/native';
import { CountList } from './CountList.native';
import { holdPress } from '@congress/test-utils/fixtures/mobile-helpers';
import { colors, type } from './tokens.generated';

describe('CountList', () => {
  test('labels and their numbers in serif, a line over each', async () => {
    await render(
      <CountList
        counts={[
          { label: 'Introduced', value: 20654 },
          { label: 'Became law', value: 0 },
        ]}
      />,
    );
    expect(screen.getByText('Introduced')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    const number = StyleSheet.flatten(screen.getByText('20,654').props.style);
    expect(number.fontSize).toBe(type.tablet.figureSm.fontSize);
    expect(number.fontFamily).toContain('Caslon');
    const row = screen.getByText('Introduced').parent!;
    expect(StyleSheet.flatten(row.props.style as never)).toMatchObject({ borderTopColor: colors.light.border, borderTopWidth: 1 });
  });

  const linked = [
    { label: 'Amendments', value: 7308, href: '/browse/amendments', testID: 'a' },
    { label: 'House', href: '/votes?chamber=house' },
  ];

  test('with links, each row is one, at least 44 points tall, named as a phrase', async () => {
    const { navigator } = await renderWithStore(<CountList counts={linked} />);
    expect(screen.getByRole('link', { name: 'Amendments, 7,308' })).toBe(screen.getByTestId('a'));
    expect(screen.getByTestId('a')).toHaveStyle({ minHeight: 44, flexDirection: 'row', flexWrap: 'wrap' });
    // room for six digits in every row, counted or not
    expect(screen.getAllByText('000,000', { includeHiddenElements: true })).toHaveLength(2);
    await fireEvent.press(screen.getByRole('link', { name: 'House' }));
    expect(navigator.push).toHaveBeenCalledWith('/votes?chamber=house');
    await holdPress(fireEvent as never, screen.getByTestId('a'));
    expect(screen.getByText('Amendments')).toHaveStyle({ textDecorationLine: 'underline' });
  });

  test('a row with no value leaves the place empty', async () => {
    await render(<CountList counts={[{ label: 'House', testID: 'h' }]} />);
    expect(screen.getByTestId('h')).toHaveTextContent('House');
  });

  test('nothing without counts', async () => {
    const { toJSON } = await render(<CountList counts={[]} />);
    expect(toJSON()).toBeNull();
  });
});
