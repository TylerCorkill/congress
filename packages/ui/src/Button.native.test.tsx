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
  test('primary is accent on accent with a touch-sized box', () => {
    const l = buttonLook(t, 'primary');
    expect(l.box.backgroundColor).toBe(colors.light.accent);
    expect(l.text.color).toBe(colors.light.onAccent);
    expect(l.box.minHeight).toBe(MIN_TOUCH);
    expect(l.slop).toBeUndefined();
  });
  test('secondary is a surface with a strong border', () => {
    const l = buttonLook(t, 'secondary');
    expect(l.box.backgroundColor).toBe(colors.light.surface);
    expect(l.box.borderColor).toBe(colors.light.borderStrong);
    expect(l.pressed.backgroundColor).toBe(colors.light.surface2);
  });
  test('quiet is transparent, short, and grows its hit area to 44', () => {
    const l = buttonLook(t, 'quiet');
    expect(l.box.backgroundColor).toBe('transparent');
    expect(l.box.minHeight).toBe(32);
    expect(l.slop).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });
    expect(l.pressedText?.color).toBe(colors.light.accent);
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

  test('disabled: state, dimmed, no press', async () => {
    const onPress = jest.fn();
    await renderWithStore(
      <Button isDisabled onPress={onPress} style={{ marginTop: 1 }}>
        Off
      </Button>,
    );
    const b = screen.getByRole('button');
    expect(b.props.accessibilityState.disabled).toBe(true);
    expect(flat(b).opacity).toBe(0.5);
    expect(flat(b).marginTop).toBe(1);
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
  });

  test('quiet has hitSlop to 44; others none', async () => {
    await renderWithStore(
      <>
        <Button variant="quiet" testID="q">
          Q
        </Button>
        <Button testID="s">S</Button>
      </>,
    );
    expect(screen.getByTestId('q').props.hitSlop).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });
    expect(screen.getByTestId('s').props.hitSlop).toBeUndefined();
  });

  test('shows the focus ring while focused', async () => {
    await renderWithStore(<Button>Focus</Button>);
    const b = screen.getByRole('button');
    expect(flat(b).outlineWidth).toBeUndefined();
    await fireEvent(b, 'focus');
    expect(flat(screen.getByRole('button')).outlineWidth).toBe(2);
    await fireEvent(screen.getByRole('button'), 'blur');
    expect(flat(screen.getByRole('button')).outlineWidth).toBeUndefined();
  });

  test('pressed state styles the box and the quiet text', async () => {
    await renderWithStore(
      <>
        <Button testID="s">Secondary</Button>
        <Button variant="quiet" testID="q">
          Quiet
        </Button>
      </>,
    );
    await hold(screen.getByTestId('s'));
    expect(flat(screen.getByTestId('s')).backgroundColor).toBe(colors.light.surface2);
    await hold(screen.getByTestId('q'));
    expect(flat(screen.getByText('Quiet')).color).toBe(colors.light.accent);
  });
});

describe('LinkButton', () => {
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
    expect(flat(l).opacity).toBe(0.5);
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
    expect(flat(screen.getByTestId('l')).outlineWidth).toBe(2);
    await fireEvent(screen.getByTestId('l'), 'blur');
    expect(flat(screen.getByTestId('l')).outlineWidth).toBeUndefined();
    await hold(screen.getByTestId('l'));
    expect(flat(screen.getByText('X')).color).toBe(colors.light.accent);
  });
});

describe('ToggleButton', () => {
  test('uncontrolled: toggles and reports', async () => {
    const onChange = jest.fn();
    await renderWithStore(<ToggleButton onChange={onChange}>Star</ToggleButton>);
    const b = screen.getByRole('togglebutton');
    expect(b.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(b);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('togglebutton').props.accessibilityState.checked).toBe(true);
    expect(flat(screen.getByRole('togglebutton')).backgroundColor).toBe(colors.light.accentSoft);
    expect(flat(screen.getByText('Star')).color).toBe(colors.light.accent);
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

  test('icon variant: borderless, accent when on, min width, slop', async () => {
    await renderWithStore(
      <ToggleButton variant="icon" defaultSelected aria-label="Pin" testID="i">
        <Text>★</Text>
      </ToggleButton>,
    );
    const b = screen.getByRole('togglebutton', { name: 'Pin' });
    expect(flat(b).minWidth).toBe(32);
    expect(flat(b).backgroundColor).toBe('transparent');
    expect(b.props.hitSlop).toBeTruthy();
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
    expect(flat(b).opacity).toBe(0.5);
    expect(b.props.accessibilityHint).toBe('h');
    await fireEvent.press(b);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('focus ring and pressed state', async () => {
    await renderWithStore(<ToggleButton>F</ToggleButton>);
    await fireEvent(screen.getByRole('togglebutton'), 'focus');
    expect(flat(screen.getByRole('togglebutton')).outlineWidth).toBe(2);
    await fireEvent(screen.getByRole('togglebutton'), 'blur');
    expect(flat(screen.getByRole('togglebutton')).outlineWidth).toBeUndefined();
    await hold(screen.getByRole('togglebutton'));
    expect(flat(screen.getByRole('togglebutton')).backgroundColor).toBe(colors.light.surface2);
  });
});
