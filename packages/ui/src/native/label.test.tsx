import { describe, expect, test } from '@jest/globals';
import { StyleSheet, Text as RNText, View } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { label, textOf } from './label';

describe('label', () => {
  test('strings and numbers become one single-line Text with the style and cap', async () => {
    await render(<View>{label(['Page ', 3], { color: 'red' }, 1.4)}</View>);
    const node = screen.getByText('Page 3');
    expect(node.props.numberOfLines).toBe(1);
    expect(node.props.maxFontSizeMultiplier).toBe(1.4);
    expect(StyleSheet.flatten(node.props.style).color).toBe('red');
  });

  test('lines 0 lets a label wrap', async () => {
    await render(<View>{label('Open on congress.gov', {}, 1.4, 0)}</View>);
    expect(screen.getByText('Open on congress.gov').props.numberOfLines).toBe(0);
  });

  test('nothing renders nothing', () => {
    expect(label(undefined, {})).toBeNull();
    expect(label([], {})).toBeNull();
  });

  test('elements stay as they are and loose text around them is wrapped', async () => {
    await render(<View>{label(['a', <View key="v" testID="icon" />, 'b'], { color: 'blue' })}</View>);
    expect(screen.getByTestId('icon')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('a').props.style).color).toBe('blue');
    expect(screen.getByText('b')).toBeTruthy();
  });

  test('a lone element is returned as it is', async () => {
    await render(<View>{label(<RNText>x</RNText>, {})}</View>);
    expect(screen.getByText('x')).toBeTruthy();
  });
});

describe('textOf', () => {
  test('joins strings and numbers, and descends into elements', () => {
    expect(textOf(['Bills ', <RNText key="a">and {'laws'}</RNText>, 2])).toBe('Bills and laws2');
  });

  test('elements without text, and nothing, give an empty string', () => {
    expect(textOf(<View />)).toBe('');
    expect(textOf(null)).toBe('');
    // Children.toArray keeps a bigint child; textOf reads only strings, numbers and elements.
    expect(textOf(10n)).toBe('');
  });
});
