import { describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { SearchField, TextField } from './TextField.native';
import { FocusRingColor } from './native/ringColor';
import { colors } from './tokens.generated';

describe('TextField', () => {
  test('label, value, placeholder and accessible name', async () => {
    await render(<TextField label="Bill number" placeholder="e.g. 1234" defaultValue="42" />);
    const input = screen.getByLabelText('Bill number');
    expect(input.props.value).toBe('42');
    expect(input.props.placeholder).toBe('e.g. 1234');
    expect(screen.getByText('Bill number', { includeHiddenElements: true })).toBeTruthy();
    expect(input.props.accessibilityState.disabled).toBe(false);
  });

  test('typing updates an uncontrolled field and reports', async () => {
    const onChange = jest.fn();
    await render(<TextField aria-label="Name" onChange={onChange} />);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'abc');
    expect(onChange).toHaveBeenCalledWith('abc');
    expect(screen.getByLabelText('Name').props.value).toBe('abc');
  });

  test('a controlled field shows the given value, and works without a handler', async () => {
    await render(<TextField aria-label="C" value="fixed" />);
    await fireEvent.changeText(screen.getByLabelText('C'), 'new');
    expect(screen.getByLabelText('C').props.value).toBe('fixed');
  });

  test('submit reports the text', async () => {
    const onSubmit = jest.fn();
    await render(<TextField aria-label="S" defaultValue="hello" onSubmit={onSubmit} />);
    await fireEvent(screen.getByLabelText('S'), 'submitEditing');
    expect(onSubmit).toHaveBeenCalledWith('hello');
  });

  test('submit without a handler is harmless', async () => {
    await render(<TextField aria-label="S" />);
    await fireEvent(screen.getByLabelText('S'), 'submitEditing');
  });

  test('description is the hint and shown below', async () => {
    await render(<TextField label="L" description="Six digits" />);
    expect(screen.getByLabelText('L').props.accessibilityHint).toBe('Six digits');
    expect(screen.getByText('Six digits', { includeHiddenElements: true })).toBeTruthy();
  });

  test('a node label gives the text of the label as the name; an empty one none', async () => {
    await render(
      <>
        <TextField label={<Text>Element label</Text>} testID="a" />
        <TextField testID="b" />
      </>,
    );
    expect(screen.getByTestId('a').props.accessibilityLabel).toBe('Element label');
    expect(screen.getByTestId('b').props.accessibilityLabel).toBeUndefined();
  });

  test('the input sets no line height, which would drop the text in the box on iOS', async () => {
    await render(<TextField label="F" />);
    expect(StyleSheet.flatten(screen.getByLabelText('F').props.style).lineHeight).toBeUndefined();
  });

  test('focus shows the accent ring on the box', async () => {
    await render(<TextField aria-label="F" />);
    expect(JSON.stringify(screen.toJSON())).not.toContain('outlineWidth');
    await fireEvent(screen.getByLabelText('F'), 'focus');
    expect(JSON.stringify(screen.toJSON())).toContain('outlineWidth');
    await fireEvent(screen.getByLabelText('F'), 'blur');
    expect(JSON.stringify(screen.toJSON())).not.toContain('outlineWidth');
  });

  test('disabled and read-only are not editable; disabled is dashed and muted', async () => {
    await render(
      <>
        <TextField aria-label="D" isDisabled />
        <TextField aria-label="R" isReadOnly />
        <TextField aria-label="E" />
      </>,
    );
    expect(screen.getByLabelText('D', { includeHiddenElements: true }).props.editable).toBe(false);
    expect(screen.getByLabelText('D', { includeHiddenElements: true }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByLabelText('R').props.editable).toBe(false);
    expect(screen.getByLabelText('E').props.editable).toBe(true);
    const disabled = screen.getByLabelText('D', { includeHiddenElements: true });
    expect(StyleSheet.flatten(disabled.props.style).color).toBe(colors.light.muted);
    expect(StyleSheet.flatten(disabled.parent!.props.style)).toMatchObject({ borderStyle: 'dashed' });
    expect(StyleSheet.flatten(disabled.parent!.props.style).opacity).toBeUndefined();
  });

  test('the box is 48px, and its ring takes FocusRingColor', async () => {
    await render(
      <FocusRingColor value="#abcdef">
        <TextField aria-label="F" />
      </FocusRingColor>,
    );
    await fireEvent(screen.getByLabelText('F'), 'focus');
    expect(StyleSheet.flatten(screen.getByLabelText('F').parent!.props.style)).toMatchObject({ minHeight: 48, outlineColor: '#abcdef' });
  });

  test('keyboard options pass through; autoComplete maps known hints, else off', async () => {
    await render(
      <>
        <TextField aria-label="A" autoComplete="email" keyboardType="email-address" autoCapitalize="words" returnKeyType="go" autoFocus />
        <TextField aria-label="B" autoComplete="cc-number" />
        <TextField aria-label="C" />
      </>,
    );
    const a = screen.getByLabelText('A');
    expect(a.props.autoComplete).toBe('email');
    expect(a.props.keyboardType).toBe('email-address');
    expect(a.props.autoCapitalize).toBe('words');
    expect(a.props.returnKeyType).toBe('go');
    expect(screen.getByLabelText('B').props.autoComplete).toBe('off');
    expect(screen.getByLabelText('C').props.autoComplete).toBeUndefined();
  });

  test('the navy tone uses the masthead field colours', async () => {
    await render(<SearchField aria-label="N" tone="navy" label="Nav" />);
    expect(JSON.stringify(screen.toJSON())).toContain(colors.light.navyField);
    expect(screen.getByLabelText('N').props.placeholderTextColor).toBe(colors.light.onNavyMuted);
    await fireEvent(screen.getByLabelText('N'), 'focus');
    expect(JSON.stringify(screen.toJSON())).toContain(`"outlineColor":"${colors.light.onMasthead}"`);
  });
});

describe('SearchField', () => {
  test('search keyboard defaults', async () => {
    await render(<SearchField aria-label="Search" />);
    const input = screen.getByLabelText('Search');
    expect(input.props.returnKeyType).toBe('search');
    expect(input.props.autoCapitalize).toBe('none');
    expect(input.props.autoCorrect).toBe(false);
    expect(screen.queryByLabelText('Clear')).toBeNull();
  });

  test('the clear button says "Clear"', async () => {
    await render(<SearchField aria-label="Search" defaultValue="tax" />);
    expect(screen.getByText('Clear')).toBeTruthy();
    expect(screen.queryByText('\u00d7')).toBeNull();
  });

  test('the clear button appears with text and clears it', async () => {
    const onChange = jest.fn();
    const onClear = jest.fn();
    await render(<SearchField aria-label="Search" defaultValue="tax" onChange={onChange} onClear={onClear} tone="navy" />);
    await fireEvent.press(screen.getByLabelText('Clear'));
    expect(onChange).toHaveBeenCalledWith('');
    expect(onClear).toHaveBeenCalled();
    expect(screen.getByLabelText('Search').props.value).toBe('');
    expect(screen.queryByLabelText('Clear')).toBeNull();
  });

  test('clearing without handlers; no clear button when disabled', async () => {
    const { rerender } = await render(<SearchField aria-label="Search" defaultValue="x" />);
    await fireEvent.press(screen.getByLabelText('Clear'));
    expect(screen.getByLabelText('Search').props.value).toBe('');
    await rerender(<SearchField aria-label="Search" value="x" isDisabled />);
    expect(screen.queryByLabelText('Clear')).toBeNull();
  });

  test('the caller can override the return key and capitalisation', async () => {
    await render(<SearchField aria-label="S" returnKeyType="done" autoCapitalize="sentences" />);
    expect(screen.getByLabelText('S').props.returnKeyType).toBe('done');
    expect(screen.getByLabelText('S').props.autoCapitalize).toBe('sentences');
    expect(StyleSheet.flatten(screen.getByLabelText('S').props.style).minHeight).toBe(46);
  });
});
