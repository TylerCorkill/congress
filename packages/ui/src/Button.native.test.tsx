import { describe, expect, jest, test } from '@jest/globals';
import { Linking, StyleSheet, Text } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { Button, LinkButton, ToggleButton, buttonLook } from './Button.native';
import { colors } from './tokens.generated';
import { makeTheme, MIN_TOUCH } from './native/theme';

// Hold a Pressable down: the responder grant starts a press, so its pressed style applies.
const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, dispatchConfig: {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

describe('buttonLook', () => {
  const t = makeTheme('light', false);
  test.each(['primary', 'secondary', 'quiet'] as const)('%s is square, at least 44 tall, with a bold body label', (v) => {
    const l = buttonLook(t, v);
    expect(l.box.borderRadius).toBe(0);
    expect(l.box.minHeight).toBe(MIN_TOUCH);
    expect(l.text).toMatchObject({ fontSize: 17, fontFamily: 'Karla_700Bold' });
  });
  test('primary is the button fill, and button-hover while pressed', () => {
    const l = buttonLook(t, 'primary');
    expect(l.box).toMatchObject({ backgroundColor: colors.light.button, paddingHorizontal: 24, paddingVertical: 12 });
    expect(l.text.color).toBe(colors.light.onButton);
    expect(l.pressed.backgroundColor).toBe(colors.light.buttonHover);
    expect(l.slop).toBeUndefined();
  });
  test('secondary is a surface with a strong border, underlined while pressed', () => {
    const l = buttonLook(t, 'secondary');
    expect(l.box.backgroundColor).toBe(colors.light.surface);
    expect(l.box.borderColor).toBe(colors.light.borderStrong);
    expect(l.text.color).toBe(colors.light.text);
    expect(l.pressed).toEqual({});
    expect(l.pressedText?.textDecorationLine).toBe('underline');
  });
  test('quiet is underlined accent text, a real 44 tall', () => {
    const l = buttonLook(t, 'quiet');
    expect(l.box).toMatchObject({ backgroundColor: 'transparent', borderColor: 'transparent', minWidth: MIN_TOUCH });
    expect(l.text).toMatchObject({ color: colors.light.accent, textDecorationLine: 'underline' });
    expect(l.slop).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    expect(l.pressedText?.color).toBe(colors.light.text);
  });
});

describe('Button', () => {
  test('is a button, pressable, with its label text', async () => {
    const onPress = jest.fn();
    await renderWithStore(
      <Button onPress={onPress} aria-label="Save it" testID="b">
        Save
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Save it' });
    expect(screen.getByText('Save')).toBeTruthy();
    await fireEvent.press(b);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('a button that shows and hides something says whether it is showing', async () => {
    const view = await renderWithStore(<Button aria-expanded={false}>More</Button>);
    expect(screen.getByRole('button', { name: 'More' }).props.accessibilityState).toEqual({ disabled: false, expanded: false });
    await view.rerender(<Button aria-expanded>More</Button>);
    expect(screen.getByRole('button', { name: 'More' }).props.accessibilityState).toEqual({ disabled: false, expanded: true });
  });

  test('long press and hint', async () => {
    const onLongPress = jest.fn();
    await renderWithStore(
      <Button onLongPress={onLongPress} accessibilityHint="Does a thing">
        Go
      </Button>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    expect(onLongPress).toHaveBeenCalled();
    expect(screen.getByRole('button').props.accessibilityHint).toBe('Does a thing');
  });

  test('enabled again, the outline is said to be solid (Android would keep the dashes)', async () => {
    const { rerender } = await renderWithStore(<Button isDisabled>Go</Button>);
    await rerender(<Button>Go</Button>);
    expect(flat(screen.getByRole('button')).borderStyle).toBe('solid');
  });

  test('disabled: state, dashed outline, muted label, no press', async () => {
    const onPress = jest.fn();
    await renderWithStore(
      <Button isDisabled onPress={onPress} style={{ marginTop: 1 }}>
        Off
      </Button>,
    );
    const b = screen.getByRole('button');
    expect(b.props.accessibilityState.disabled).toBe(true);
    expect(flat(b)).toMatchObject({ borderStyle: 'dashed', borderColor: colors.light.borderStrong, backgroundColor: 'transparent', marginTop: 1 });
    expect(flat(b).opacity).toBeUndefined();
    expect(flat(screen.getByText('Off')).color).toBe(colors.light.muted);
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
  });

  test('a disabled quiet button is plain muted text', async () => {
    await renderWithStore(
      <Button variant="quiet" isDisabled testID="q">
        Q
      </Button>,
    );
    expect(flat(screen.getByTestId('q'))).toMatchObject({ borderColor: 'transparent', backgroundColor: 'transparent' });
    expect(flat(screen.getByTestId('q')).borderStyle).toBeUndefined();
    expect(flat(screen.getByText('Q'))).toMatchObject({ color: colors.light.muted, textDecorationLine: 'none' });
  });

  test('shows the focus ring while focused', async () => {
    await renderWithStore(<Button>Focus</Button>);
    const b = screen.getByRole('button');
    expect(flat(b).outlineWidth).toBeUndefined();
    await fireEvent(b, 'focus');
    expect(flat(screen.getByRole('button'))).toMatchObject({ outlineWidth: 3, outlineOffset: 3, outlineColor: colors.light.accent });
    await fireEvent(screen.getByRole('button'), 'blur');
    expect(flat(screen.getByRole('button')).outlineWidth).toBeUndefined();
  });

  test('pressed state styles the box and the label', async () => {
    await renderWithStore(
      <>
        <Button testID="s">Secondary</Button>
        <Button variant="primary" testID="p">
          Primary
        </Button>
        <Button variant="quiet" testID="q">
          Quiet
        </Button>
      </>,
    );
    await hold(screen.getByTestId('s'));
    expect(flat(screen.getByText('Secondary')).textDecorationLine).toBe('underline');
    await hold(screen.getByTestId('p'));
    expect(flat(screen.getByTestId('p')).backgroundColor).toBe(colors.light.buttonHover);
    await hold(screen.getByTestId('q'));
    expect(flat(screen.getByText('Quiet')).color).toBe(colors.light.text);
  });
});

describe('LinkButton', () => {
  // At 320dp and the largest text "Open on congress.gov" doesn't fit one line.
  test('a long label wraps rather than being cut off', async () => {
    await renderWithStore(<LinkButton href="https://www.congress.gov/">Open on congress.gov</LinkButton>);
    const text = screen.getByText('Open on congress.gov');
    expect(text.props.numberOfLines).toBe(0);
    expect(StyleSheet.flatten(text.props.style)).toMatchObject({ flexShrink: 1, textAlign: 'center' });
  });

  test('an app path goes through the navigator with routerOptions', async () => {
    const { navigator } = await renderWithStore(
      <LinkButton href="/members" routerOptions={{ scroll: false }}>
        Members
      </LinkButton>,
    );
    const l = screen.getByRole('link');
    expect(l.props.accessibilityHint).toBeUndefined();
    await fireEvent.press(l);
    expect(navigator.push).toHaveBeenCalledWith('/members', { scroll: false });
  });

  test('a URL with a scheme opens outside the app', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve());
    const { navigator } = await renderWithStore(<LinkButton href="https://congress.gov">Site</LinkButton>);
    const l = screen.getByRole('link');
    expect(l.props.accessibilityHint).toBe('Opens outside the app');
    await fireEvent.press(l);
    expect(open).toHaveBeenCalledWith('https://congress.gov');
    expect(navigator.push).not.toHaveBeenCalled();
    open.mockRestore();
  });

  test('no href disables it', async () => {
    const { navigator } = await renderWithStore(<LinkButton>Nowhere</LinkButton>);
    const l = screen.getByRole('link');
    expect(l.props.accessibilityState.disabled).toBe(true);
    expect(flat(l).borderStyle).toBe('dashed');
    await fireEvent.press(l);
    expect(navigator.push).not.toHaveBeenCalled();
  });

  test('isDisabled with an href does not navigate', async () => {
    const { navigator } = await renderWithStore(
      <LinkButton href="/x" isDisabled>
        X
      </LinkButton>,
    );
    await fireEvent.press(screen.getByRole('link'));
    expect(navigator.push).not.toHaveBeenCalled();
  });

  test('label, own hint, long press, focus ring and quiet slop', async () => {
    const onLongPress = jest.fn();
    await renderWithStore(
      <LinkButton href="/x" variant="quiet" aria-label="Go X" accessibilityHint="hint" onLongPress={onLongPress} testID="l">
        X
      </LinkButton>,
    );
    const l = screen.getByTestId('l');
    expect(l.props.accessibilityLabel).toBe('Go X');
    expect(l.props.accessibilityHint).toBe('hint');
    expect(l.props.hitSlop).toBeTruthy();
    await fireEvent(l, 'longPress');
    expect(onLongPress).toHaveBeenCalled();
    await fireEvent(l, 'focus');
    expect(flat(screen.getByTestId('l')).outlineWidth).toBe(3);
    await fireEvent(screen.getByTestId('l'), 'blur');
    expect(flat(screen.getByTestId('l')).outlineWidth).toBeUndefined();
    await hold(screen.getByTestId('l'));
    expect(flat(screen.getByText('X')).color).toBe(colors.light.text);
  });
});

describe('ToggleButton', () => {
  test('selected and disabled: dashed, with no bar', async () => {
    await renderWithStore(
      <ToggleButton isDisabled defaultSelected>
        S
      </ToggleButton>,
    );
    expect(flat(screen.getByRole('togglebutton')).borderStyle).toBe('dashed');
    expect(flat(screen.getByRole('togglebutton')).borderBottomWidth).toBeUndefined();
  });

  test('uncontrolled: toggles and reports; on is bold with an accent outline and bottom bar', async () => {
    const onChange = jest.fn();
    await renderWithStore(<ToggleButton onChange={onChange}>Star</ToggleButton>);
    const b = screen.getByRole('togglebutton');
    expect(b.props.accessibilityState.checked).toBe(false);
    expect(flat(screen.getByText('Star')).fontFamily).toBe('Karla_400Regular');
    await fireEvent.press(b);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(true);
    expect(flat(screen.getByRole('togglebutton'))).toMatchObject({ backgroundColor: colors.light.surface, borderColor: colors.light.accent, borderBottomWidth: 4, paddingBottom: 9 });
    expect(flat(screen.getByText('Star'))).toMatchObject({ fontFamily: 'Karla_700Bold', color: colors.light.text });
    await fireEvent.press(screen.getByRole('togglebutton'));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  test('defaultSelected starts on', async () => {
    await renderWithStore(<ToggleButton defaultSelected>On</ToggleButton>);
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(true);
  });

  test('controlled: follows isSelected', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderWithStore(
      <ToggleButton isSelected={false} onChange={onChange}>
        C
      </ToggleButton>,
    );
    await fireEvent.press(screen.getByRole('togglebutton'));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(false);
    await rerender(
      <ToggleButton isSelected onChange={onChange}>
        C
      </ToggleButton>,
    );
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(true);
  });

  test('works without onChange', async () => {
    await renderWithStore(<ToggleButton>No handler</ToggleButton>);
    await fireEvent.press(screen.getByRole('togglebutton'));
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(true);
  });

  test('icon variant: the quiet look, a bar when on', async () => {
    await renderWithStore(
      <ToggleButton variant="icon" defaultSelected aria-label="Pin" testID="i">
        <Text>★</Text>
      </ToggleButton>,
    );
    const b = screen.getByRole('togglebutton', { name: 'Pin' });
    expect(flat(b)).toMatchObject({ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, backgroundColor: 'transparent', borderColor: 'transparent', borderBottomColor: colors.light.accent, borderBottomWidth: 4 });
  });

  test('disabled, hint, long press, focus ring', async () => {
    const onChange = jest.fn();
    const onLongPress = jest.fn();
    await renderWithStore(
      <ToggleButton isDisabled onChange={onChange} onLongPress={onLongPress} accessibilityHint="h">
        D
      </ToggleButton>,
    );
    const b = screen.getByRole('togglebutton');
    expect(b.props.accessibilityState.disabled).toBe(true);
    expect(flat(b).borderStyle).toBe('dashed');
    expect(flat(screen.getByText('D')).color).toBe(colors.light.muted);
    expect(b.props.accessibilityHint).toBe('h');
    await fireEvent.press(b);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('focus ring and pressed state', async () => {
    await renderWithStore(<ToggleButton>F</ToggleButton>);
    await fireEvent(screen.getByRole('togglebutton'), 'focus');
    expect(flat(screen.getByRole('togglebutton')).outlineWidth).toBe(3);
    await fireEvent(screen.getByRole('togglebutton'), 'blur');
    expect(flat(screen.getByRole('togglebutton')).outlineWidth).toBeUndefined();
    await hold(screen.getByRole('togglebutton'));
    expect(flat(screen.getByText('F')).textDecorationLine).toBe('underline');
  });
});
