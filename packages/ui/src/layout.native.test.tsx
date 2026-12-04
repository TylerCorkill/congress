import { describe, expect, test } from '@jest/globals';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Empty, Spacer, Stack } from './layout.native';
import { colors } from './tokens.generated';

describe('layout', () => {
  test('Spacer takes the free space', async () => {
    await render(
      <View testID="row">
        <Spacer />
      </View>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('row').children[0] as never)).toBeDefined();
    expect(JSON.stringify(screen.toJSON())).toContain('"flex":1');
  });

  test('Stack is a column with a 16 gap; style merges', async () => {
    await render(
      <Stack style={{ marginTop: 3 }}>
        <View testID="a" />
        <View testID="b" />
      </Stack>,
    );
    const style = StyleSheet.flatten(screen.getByTestId('a').parent!.props.style);
    expect(style).toMatchObject({ gap: 16, marginTop: 3 });
  });

  test('Empty centres muted text', async () => {
    await render(<Empty style={{ marginTop: 1 }}>Nothing here</Empty>);
    const text = screen.getByText('Nothing here');
    const style = StyleSheet.flatten(text.props.style);
    expect(style.color).toBe(colors.light.muted);
    expect(style.textAlign).toBe('center');
  });
});
