import { describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { SegmentedControl } from './SegmentedControl.native';
import { colors } from './tokens.generated';

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

const options: [string, string][] = [
  ['all', 'All'],
  ['house', 'House'],
  ['senate', 'Senate'],
];

describe('SegmentedControl', () => {
  test('a radiogroup of radios with the selected one checked', async () => {
    await render(<SegmentedControl aria-label="Chamber" options={options} value="house" onChange={() => {}} />);
    expect(screen.getByLabelText('Chamber').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    const house = screen.getByRole('radio', { name: 'House' });
    expect(house.props.accessibilityState).toMatchObject({ checked: true, selected: true });
    expect(flat(house)).toMatchObject({ backgroundColor: colors.light.surface, borderBottomWidth: 3, borderBottomColor: colors.light.accent });
    expect(flat(screen.getByText('House')).fontFamily).toBe('Karla_700Bold');
    expect(flat(screen.getByText('All')).fontFamily).toBe('Karla_400Regular');
    expect(flat(screen.getByRole('radio', { name: 'All' })).borderBottomColor).toBe('transparent');
    expect(screen.getByRole('radio', { name: 'All' }).props.accessibilityState.checked).toBe(false);
  });

  test('pressing another option changes; pressing the selected one does not', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl aria-label="Chamber" options={options} value="house" onChange={onChange} style={{ marginTop: 1 }} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    expect(onChange).toHaveBeenCalledWith('senate');
  });

  test('segments are touch sized; only the first lacks a left border', async () => {
    await render(<SegmentedControl aria-label="c" options={options} value="all" onChange={() => {}} />);
    const [a, b] = screen.getAllByRole('radio');
    expect(flat(a).minHeight).toBe(44);
    expect(flat(a).borderLeftWidth).toBe(0);
    expect(flat(b).borderLeftWidth).toBe(1);
  });

  test('pressed and focused styles', async () => {
    await render(<SegmentedControl aria-label="c" options={options} value="all" onChange={() => {}} />);
    const house = () => screen.getByRole('radio', { name: 'House' });
    await hold(house());
    expect(flat(screen.getByText('House')).textDecorationLine).toBe('underline');
    await fireEvent(house(), 'focus');
    expect(flat(house()).outlineWidth).toBe(3);
    await fireEvent(house(), 'blur');
    expect(flat(house()).outlineWidth).toBeUndefined();
  });

  test('element labels have no accessibility label of their own', async () => {
    await render(<SegmentedControl aria-label="c" options={[['a', <Text key="x">{''}</Text>]]} value="a" onChange={() => {}} />);
    expect(screen.getByRole('radio').props.accessibilityLabel).toBeUndefined();
  });
});
