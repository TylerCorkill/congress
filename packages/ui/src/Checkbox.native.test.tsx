import { describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { Checkbox, Switch } from './Checkbox.native';
import { colors } from './tokens.generated';

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const tree = () => JSON.stringify(screen.toJSON());
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

describe('Checkbox', () => {
  test('role, label from its text, unchecked by default', async () => {
    await render(<Checkbox>Remember me</Checkbox>);
    const c = screen.getByRole('checkbox', { name: 'Remember me' });
    expect(c.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(flat(c).minHeight).toBe(44);
  });

  test('uncontrolled toggling reports through onChange', async () => {
    const onChange = jest.fn();
    await render(<Checkbox onChange={onChange}>Agree</Checkbox>);
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  test('toggles without an onChange', async () => {
    await render(<Checkbox>Plain</Checkbox>);
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(true);
  });

  test('defaultSelected and controlled isSelected', async () => {
    const { rerender } = await render(<Checkbox defaultSelected>A</Checkbox>);
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(true);
    await rerender(
      <Checkbox isSelected={false} defaultSelected>
        A
      </Checkbox>,
    );
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
  });

  test('indeterminate reads as mixed', async () => {
    await render(<Checkbox isIndeterminate>Some</Checkbox>);
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe('mixed');
  });

  test('aria-label wins over the text; no label without text', async () => {
    await render(
      <>
        <Checkbox aria-label="Custom" testID="a">
          Visible
        </Checkbox>
        <Checkbox testID="b" aria-label={undefined}>
          <Text>{''}</Text>
        </Checkbox>
      </>,
    );
    expect(screen.getByTestId('a').props.accessibilityLabel).toBe('Custom');
    expect(screen.getByTestId('b').props.accessibilityLabel).toBeUndefined();
  });

  test('disabled does not toggle: a dashed box with no fill, and muted text', async () => {
    const onChange = jest.fn();
    await render(
      <Checkbox isDisabled onChange={onChange} style={{ marginTop: 2 }}>
        Off
      </Checkbox>,
    );
    const c = screen.getByRole('checkbox');
    expect(c.props.accessibilityState.disabled).toBe(true);
    expect(flat(c).opacity).toBeUndefined();
    expect(flat(screen.getByText('Off')).color).toBe(colors.light.muted);
    expect(tree()).toContain('"borderStyle":"dashed"');
    await fireEvent.press(c);
    expect(onChange).not.toHaveBeenCalled();
  });

  test.each([
    ['checked', { defaultSelected: true }],
    ['indeterminate', { isIndeterminate: true }],
  ])('a disabled %s box keeps its mark, in muted, without the accent', async (_name, props) => {
    await render(
      <Checkbox isDisabled {...props}>
        Off
      </Checkbox>,
    );
    expect(tree()).toContain(colors.light.muted);
    expect(tree()).not.toContain(colors.light.accent);
  });

  test('a square box, at least 44pt both ways', async () => {
    await render(<Checkbox aria-label="Row" />);
    expect(flat(screen.getByRole('checkbox'))).toMatchObject({ minHeight: 44, minWidth: 44 });
    expect(tree()).toContain('"width":18,"height":18');
    expect(tree()).not.toContain('borderRadius');
  });

  test('focus ring and pressed opacity', async () => {
    await render(<Checkbox>Ring</Checkbox>);
    await fireEvent(screen.getByRole('checkbox'), 'focus');
    expect(JSON.stringify(screen.toJSON())).toContain('outlineWidth');
    await fireEvent(screen.getByRole('checkbox'), 'blur');
    expect(JSON.stringify(screen.toJSON())).not.toContain('outlineWidth');
    await hold(screen.getByRole('checkbox'));
    expect(flat(screen.getByRole('checkbox')).opacity).toBe(0.7);
  });

  test('checked box is filled with the accent', async () => {
    await render(<Checkbox defaultSelected>Filled</Checkbox>);
    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).toContain(colors.light.accent);
  });
});

describe('Switch', () => {
  test('role switch, toggles, thumb moves', async () => {
    const onChange = jest.fn();
    await render(
      <Switch onChange={onChange} testID="s">
        Show counts
      </Switch>,
    );
    const s = screen.getByRole('switch', { name: 'Show counts' });
    expect(s.props.accessibilityState.checked).toBe(false);
    expect(JSON.stringify(screen.toJSON())).toContain('"translateX":0');
    await fireEvent.press(s);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('switch').props.accessibilityState.checked).toBe(true);
    expect(JSON.stringify(screen.toJSON())).toContain('"translateX":16');
  });

  test('controlled and default', async () => {
    const { rerender } = await render(<Switch defaultSelected>X</Switch>);
    expect(screen.getByRole('switch').props.accessibilityState.checked).toBe(true);
    await rerender(<Switch isSelected={false}>X</Switch>);
    expect(screen.getByRole('switch').props.accessibilityState.checked).toBe(false);
  });

  test('disabled and aria-label', async () => {
    const onChange = jest.fn();
    await render(<Switch isDisabled aria-label="Dark" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Dark' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('a square track and thumb; on fills the track; disabled is dashed with a muted thumb', async () => {
    const { rerender } = await render(<Switch isSelected={false}>X</Switch>);
    expect(tree()).toContain(colors.light.borderStrong);
    expect(tree()).not.toContain('borderRadius');
    await rerender(<Switch isSelected>X</Switch>);
    expect(tree()).toContain(`"backgroundColor":"${colors.light.accent}"`);
    await rerender(
      <Switch isSelected isDisabled>
        X
      </Switch>,
    );
    expect(tree()).toContain('"borderStyle":"dashed"');
    expect(tree()).toContain(`"backgroundColor":"${colors.light.muted}"`);
    expect(tree()).toContain('"translateX":16');
    expect(tree()).not.toContain(colors.light.accent);
  });

  test('focus ring and pressed opacity', async () => {
    await render(<Switch>Ring</Switch>);
    await fireEvent(screen.getByRole('switch'), 'focus');
    expect(tree()).toContain('"outlineWidth":3');
    await fireEvent(screen.getByRole('switch'), 'blur');
    expect(tree()).not.toContain('outlineWidth');
    await hold(screen.getByRole('switch'));
    expect(flat(screen.getByRole('switch')).opacity).toBe(0.7);
  });
});
