import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { CountList } from './CountList.native';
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

  test('nothing without counts', async () => {
    const { toJSON } = await render(<CountList counts={[]} />);
    expect(toJSON()).toBeNull();
  });
});
