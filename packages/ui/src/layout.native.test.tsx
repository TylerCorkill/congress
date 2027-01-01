import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Empty } from './layout.native';
import { colors } from './tokens.generated';

describe('layout', () => {
  test('Empty centres muted text', async () => {
    await render(<Empty style={{ marginTop: 1 }}>Nothing here</Empty>);
    const text = screen.getByText('Nothing here');
    const style = StyleSheet.flatten(text.props.style);
    expect(style.color).toBe(colors.light.muted);
    expect(style.textAlign).toBe('center');
  });
});
