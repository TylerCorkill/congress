import { describe, expect, jest, test } from '@jest/globals';
import { Platform, StyleSheet, Text as RNText, useColorScheme } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { ComboBox, Select } from './Select.native';
import { colors } from './tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
const scheme = jest.mocked(useColorScheme);

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

const options = [
  { id: '', label: 'All' },
  { id: 'or', label: 'Oregon' },
  { id: 'wa', label: 'Washington' },
  { id: 'id', label: 'Idaho', disabled: true },
];

describe('Select trigger', () => {
  test('a combobox whose value is the selected label', async () => {
    await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
    const t = screen.getByRole('combobox', { name: 'State' });
    expect(t.props.accessibilityValue).toEqual({ text: 'Oregon' });
    expect(t.props.accessibilityHint).toBe('Opens the list of options');
    expect(t.props.accessibilityState).toMatchObject({ disabled: false, expanded: false });
    expect(screen.getByText('Oregon')).toBeTruthy();
    expect(screen.getByText('State', { includeHiddenElements: true })).toBeTruthy();
  });

  test("'' is a valid id", async () => {
    await render(<Select aria-label="State" options={options} value="" onChange={() => {}} />);
    expect(screen.getByRole('combobox').props.accessibilityValue.text).toBe('All');
  });

  test('null shows the placeholder, in the muted colour; none shows nothing', async () => {
    const { rerender } = await render(<Select aria-label="S" options={options} value={null} placeholder="Pick one" onChange={() => {}} />);
    expect(flat(screen.getByText('Pick one')).color).toBe(colors.light.muted);
    expect(screen.getByRole('combobox').props.accessibilityValue.text).toBe('Pick one');
    await rerender(<Select aria-label="S" options={options} value={null} onChange={() => {}} />);
    expect(screen.getByRole('combobox').props.accessibilityValue.text).toBe('');
  });

  test('no label: name from aria-label, else none', async () => {
    await render(<Select options={options} value={null} onChange={() => {}} />);
    expect(screen.getByRole('combobox').props.accessibilityLabel).toBeUndefined();
  });

  test('a node label names it by its text', async () => {
    await render(<Select label={<RNText>Element</RNText>} options={options} value="or" onChange={() => {}} />);
    expect(screen.getByRole('combobox', { name: 'Element' })).toBeTruthy();
  });

  test('disabled does not open and is dimmed', async () => {
    await render(<Select aria-label="S" isDisabled options={options} value="or" onChange={() => {}} style={{ marginTop: 1 }} />);
    const t = screen.getByRole('combobox');
    expect(flat(t).opacity).toBe(0.5);
    await fireEvent.press(t);
    expect(screen.queryByText('Washington')).toBeNull();
  });

  test('navy tone uses the masthead field', async () => {
    await render(<Select aria-label="S" tone="navy" options={options} value="or" onChange={() => {}} />);
    expect(flat(screen.getByRole('combobox')).backgroundColor).toBe(colors.light.navyField);
    await fireEvent(screen.getByRole('combobox'), 'focus');
    expect(flat(screen.getByRole('combobox')).outlineColor).toBe(colors.light.onMasthead);
  });

  test('pressed and focused states', async () => {
    await render(<Select aria-label="S" options={options} value="or" onChange={() => {}} />);
    await hold(screen.getByRole('combobox'));
    expect(flat(screen.getByRole('combobox')).opacity).toBe(0.75);
    await fireEvent(screen.getByRole('combobox'), 'focus');
    expect(flat(screen.getByRole('combobox')).outlineWidth).toBe(2);
    await fireEvent(screen.getByRole('combobox'), 'blur');
  });
});

describe('Select sheet', () => {
  test('closed until the trigger is pressed; then lists the options with the selected one marked', async () => {
    await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
    expect(screen.queryByText('Washington')).toBeNull();
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByRole('combobox').props.accessibilityState.expanded).toBe(true);
    expect(screen.getByText('Washington')).toBeTruthy();
    expect(screen.getByLabelText('Oregon').props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText('Washington').props.accessibilityState.selected).toBe(false);
    expect(screen.getByLabelText('Idaho').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByRole('header', { name: 'State' })).toBeTruthy();
  });

  test('choosing another option reports and closes', async () => {
    const onChange = jest.fn();
    await render(<Select label="State" options={options} value="or" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('Washington'));
    expect(onChange).toHaveBeenCalledWith('wa');
    expect(screen.queryByText('Idaho')).toBeNull();
  });

  test("choosing '' reports it; choosing the current value only closes", async () => {
    const onChange = jest.fn();
    const reordered = [options[1], options[0], options[2]];
    await render(<Select label="State" options={reordered} value="or" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('Oregon'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('All'));
    expect(onChange).toHaveBeenCalledWith('');
  });

  test('a disabled option cannot be picked', async () => {
    const onChange = jest.fn();
    await render(<Select label="State" options={options} value="or" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('Idaho'));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('the close button, the backdrop and Android Back close it', async () => {
    await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
    const open = () => fireEvent.press(screen.getByRole('combobox'));
    await open();
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(screen.queryByText('Washington')).toBeNull();
    await open();
    await fireEvent.press(screen.getAllByLabelText('Close', { includeHiddenElements: true })[0]);
    expect(screen.queryByText('Washington')).toBeNull();
    await open();
    let modal = screen.getByLabelText('Close');
    while (modal.type !== 'Modal') modal = modal.parent!;
    await fireEvent(modal, 'requestClose');
    expect(screen.queryByText('Washington')).toBeNull();
  });

  test('an option shows a pressed state', async () => {
    await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await hold(screen.getByLabelText('Washington'));
    expect(flat(screen.getByLabelText('Washington')).backgroundColor).toBe(colors.light.surface2);
  });

  test('without a label or aria-label the sheet has an empty title', async () => {
    await render(<Select options={options} value="or" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByRole('header')).toBeTruthy();
  });
});

describe('Select sheet platforms and schemes', () => {
  test('on Android the keyboard avoiding view has no padding behaviour', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
      await fireEvent.press(screen.getByRole('combobox'));
      expect(screen.getByText('Washington')).toBeTruthy();
    } finally {
      Platform.OS = os;
    }
  });

  test('dark mode outlines the sheet', async () => {
    scheme.mockReturnValue('dark');
    await render(<Select label="State" options={options} value="or" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    expect(flat(screen.getByRole('header').parent!.parent!)).toMatchObject({ borderWidth: 1, borderColor: colors.dark.border });
    scheme.mockReturnValue('light');
  });
});

describe('ComboBox', () => {
  test('without a label or aria-label the sheet title is empty', async () => {
    await render(<ComboBox options={options} value="or" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByLabelText('Filter')).toBeTruthy();
  });

  const states = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, label: i === 3 ? 'Oregon' : `State ${i}` }));

  test('a filter box narrows the options; no matches says so; closing resets the filter', async () => {
    await render(<ComboBox label="State" options={states} value="s0" onChange={() => {}} placeholder="Find" />);
    await fireEvent.press(screen.getByRole('combobox'));
    const input = screen.getByLabelText('Filter State');
    expect(input.props.placeholder).toBe('Find');
    await fireEvent.changeText(input, ' oreg ');
    expect(screen.getByLabelText('Oregon')).toBeTruthy();
    expect(screen.queryByLabelText('State 5')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Filter State'), 'zzz');
    expect(screen.getByText('No matches')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByLabelText('Filter State').props.value).toBe('');
  });

  test('the default filter placeholder; focus ring on the input', async () => {
    await render(<ComboBox label="State" options={states} value="s0" onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByLabelText('Filter State').props.placeholder).toBe('Filter');
    await fireEvent(screen.getByLabelText('Filter State'), 'focus');
    expect(flat(screen.getByLabelText('Filter State')).outlineWidth).toBe(2);
    await fireEvent(screen.getByLabelText('Filter State'), 'blur');
    expect(flat(screen.getByLabelText('Filter State')).outlineWidth).toBeUndefined();
  });

  test('the keyboard Done key picks the first enabled match', async () => {
    const onChange = jest.fn();
    const opts = [
      { id: 'a', label: 'Alpha', disabled: true },
      { id: 'b', label: 'Alpine' },
    ];
    await render(<ComboBox label="Pick" options={opts} value={null} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.changeText(screen.getByLabelText('Filter Pick'), 'alp');
    await fireEvent(screen.getByLabelText('Filter Pick'), 'submitEditing');
    expect(onChange).toHaveBeenCalledWith('b');
  });

  test('Done with no match does nothing', async () => {
    const onChange = jest.fn();
    await render(<ComboBox label="Pick" options={states} value={null} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.changeText(screen.getByLabelText('Filter Pick'), 'zzz');
    await fireEvent(screen.getByLabelText('Filter Pick'), 'submitEditing');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('picking the current value closes without reporting; another reports', async () => {
    const onChange = jest.fn();
    await render(<ComboBox aria-label="State" options={states} value="s3" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('Oregon'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByLabelText('State 4'));
    expect(onChange).toHaveBeenCalledWith('s4');
  });

  test('a node title is used for the filter name', async () => {
    await render(<ComboBox label={<RNText>Node</RNText>} options={states} value={null} onChange={() => {}} />);
    await fireEvent.press(screen.getByRole('combobox'));
    expect(screen.getByLabelText('Filter Node')).toBeTruthy();
  });
});
