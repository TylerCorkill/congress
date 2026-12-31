import { describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { RadioGroup } from './RadioGroup.native';
import { colors } from './tokens.generated';

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: unknown) => StyleSheet.flatten((n as { props: { style?: never } }).props.style) as Record<string, unknown>;
const radio = (name: string) => screen.getByRole('radio', { name });
const circle = (name: string) => flat(radio(name).children[0]);

const options: [string, string][] = [
  ['', 'All 431'],
  ['yes', 'Yes 376'],
];

describe('RadioGroup', () => {
  test('a radiogroup named by its visible label, with the selected radio checked', async () => {
    await render(<RadioGroup label="Show votes" options={options} value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Show votes').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByText('Show votes')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(radio('All 431').props.accessibilityState.checked).toBe(true);
    expect(radio('Yes 376').props.accessibilityState.checked).toBe(false);
    expect(circle('All 431').borderColor).toBe(colors.light.accent);
    expect(circle('Yes 376').borderColor).toBe(colors.light.borderStrong);
  });

  test('48pt options; the circle keeps its size beside a wrapping label', async () => {
    await render(<RadioGroup label="l" options={options} value="" onChange={() => {}} />);
    expect(flat(radio('Yes 376')).minHeight).toBe(48);
    expect(circle('Yes 376')).toMatchObject({ width: 18, height: 18, flexShrink: 0 });
    expect(flat(screen.getByText('Yes 376')).flexShrink).toBe(1);
  });

  test('pressing another option changes; pressing the selected one does not', async () => {
    const onChange = jest.fn();
    await render(<RadioGroup label="l" options={options} value="yes" onChange={onChange} style={{ marginTop: 1 }} />);
    await fireEvent.press(radio('Yes 376'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(radio('All 431'));
    expect(onChange).toHaveBeenCalledWith('');
  });

  test('pressed state and a focus ring around the circle', async () => {
    await render(<RadioGroup label="l" options={options} value="" onChange={() => {}} />);
    await hold(radio('Yes 376'));
    expect(circle('Yes 376').backgroundColor).toBe(colors.light.surface2);
    await fireEvent(radio('Yes 376'), 'focus');
    expect(circle('Yes 376').outlineWidth).toBe(3);
    expect(flat(radio('Yes 376')).outlineWidth).toBeUndefined();
    await fireEvent(radio('Yes 376'), 'blur');
    expect(circle('Yes 376').outlineWidth).toBeUndefined();
  });

  test('element labels have no accessibility label of their own', async () => {
    await render(<RadioGroup label="l" options={[['a', <Text key="x">{''}</Text>]]} value="a" onChange={() => {}} />);
    expect(screen.getByRole('radio').props.accessibilityLabel).toBeUndefined();
  });
});
