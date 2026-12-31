import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet, Text as RNText, View } from 'react-native';
import { act, fireEvent, render, screen } from '@congress/test-utils/native';
import { Button } from './Button.native';
import { Tooltip } from './Tooltip.native';
import { colors } from './tokens.generated';

type Measure = (cb: (x: number, y: number, w: number, h: number) => void) => void;
const proto = View.prototype as unknown as { measureInWindow?: Measure };
let anchor = { x: 100, y: 300, width: 80, height: 40 };
const original = proto.measureInWindow;

beforeEach(() => {
  jest.useFakeTimers();
  Dimensions.set({ window: { width: 390, height: 800, scale: 2, fontScale: 1 } });
  anchor = { x: 100, y: 300, width: 80, height: 40 };
  proto.measureInWindow = (cb) => cb(anchor.x, anchor.y, anchor.width, anchor.height);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  proto.measureInWindow = original;
});

const bubble = () => screen.getByText('Mark as seen').parent!;
const layoutBubble = (width = 120, height = 30) =>
  fireEvent(bubble(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
const bubbleStyle = () => StyleSheet.flatten(bubble().props.style);

describe('Tooltip', () => {
  test('passes the hint to the child as its accessibilityHint', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    expect(screen.getByRole('button').props.accessibilityHint).toBe('Mark as seen');
  });

  test('an element hint uses its text; an empty one leaves no hint', async () => {
    await render(
      <Tooltip content={<RNText>{''}</RNText>}>
        <Button>Seen</Button>
      </Tooltip>,
    );
    expect(screen.getByRole('button').props.accessibilityHint).toBeUndefined();
  });

  test('a non-element child is rendered as it is', async () => {
    await render(<Tooltip content="x">{null as unknown as ReactElement}</Tooltip>);
    expect(screen.toJSON()).toBeTruthy();
  });

  test('a long press shows the hint, announces it, and it hides after 3 seconds', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    expect(screen.queryByText('Mark as seen')).toBeNull();
    await fireEvent(screen.getByRole('button'), 'longPress');
    expect(screen.getByText('Mark as seen')).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Mark as seen');
    await act(async () => jest.advanceTimersByTime(2999));
    expect(screen.getByText('Mark as seen')).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(2));
    expect(screen.queryByText('Mark as seen')).toBeNull();
  });

  test('before it is measured the bubble is invisible; then it sits above the anchor', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    expect(bubbleStyle().opacity).toBe(0);
    await layoutBubble(120, 30);
    expect(bubbleStyle()).toMatchObject({ opacity: 1, left: 80, top: 300 - 30 - 8 });
  });

  test.each([
    ['top flips to bottom when there is no room above', 'top', { x: 100, y: 10, width: 80, height: 40 }, [120, 30], { top: 58 }],
    ['bottom flips to top near the screen end', 'bottom', { x: 100, y: 760, width: 80, height: 40 }, [120, 30], { top: 722 }],
    ['bottom stays below when it fits', 'bottom', { x: 100, y: 300, width: 80, height: 40 }, [120, 30], { top: 348 }],
    ['left sits beside the anchor, centred vertically', 'left', { x: 100, y: 300, width: 80, height: 40 }, [60, 30], { left: 32, top: 305 }],
    ['right sits beside the anchor, centred vertically', 'right', { x: 100, y: 300, width: 80, height: 40 }, [60, 30], { left: 188, top: 305 }],
    ['the bubble is kept on screen at the left edge', 'top', { x: 0, y: 300, width: 20, height: 40 }, [200, 30], { left: 8 }],
    ['the bubble is kept on screen at the right edge', 'top', { x: 380, y: 300, width: 20, height: 40 }, [200, 30], { left: 182 }],
  ] as const)('%s', async (_name, placement, at, [w, h], expected) => {
    anchor = { ...at };
    await render(
      <Tooltip content="Mark as seen" placement={placement}>
        <Button>Seen</Button>
      </Tooltip>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    await layoutBubble(w, h);
    expect(bubbleStyle()).toMatchObject(expected);
  });

  test('a square masthead bubble with an outline, shown without a fade or shadow', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    expect(bubbleStyle()).toMatchObject({ backgroundColor: colors.light.masthead, borderWidth: 1, borderColor: colors.light.borderStrong });
    expect(bubbleStyle().borderRadius).toBeUndefined();
    expect(bubbleStyle().boxShadow).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText('Mark as seen').props.style).color).toBe(colors.light.onMasthead);
    let modal = screen.getByLabelText('Hide hint');
    while (modal.type !== 'Modal') modal = modal.parent!;
    expect(modal.props.animationType).toBe('none');
  });

  test('measuring only happens once per show (a second layout keeps the first size)', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    await layoutBubble(120, 30);
    await layoutBubble(10, 10);
    expect(bubbleStyle().top).toBe(300 - 30 - 8);
  });

  test('tapping the hint, or Android Back, hides it', async () => {
    await render(
      <Tooltip content="Mark as seen">
        <Button>Seen</Button>
      </Tooltip>,
    );
    await fireEvent(screen.getByRole('button'), 'longPress');
    await fireEvent.press(screen.getByLabelText('Hide hint'));
    expect(screen.queryByText('Mark as seen')).toBeNull();
    await fireEvent(screen.getByRole('button'), 'longPress');
    let modal = screen.getByLabelText('Hide hint');
    while (modal.type !== 'Modal') modal = modal.parent!;
    await fireEvent(modal, 'requestClose');
    expect(screen.queryByText('Mark as seen')).toBeNull();
  });

  test('a touch held for the delay shows it', async () => {
    await render(
      <Tooltip content="Mark as seen" delay={400}>
        <RNText>child</RNText>
      </Tooltip>,
    );
    await fireEvent(screen.getByText('child').parent!, 'touchStart');
    await act(async () => jest.advanceTimersByTime(399));
    expect(screen.queryByText('Mark as seen')).toBeNull();
    await act(async () => jest.advanceTimersByTime(2));
    expect(screen.getByText('Mark as seen')).toBeTruthy();
  });

  test.each(['touchEnd', 'touchCancel', 'touchMove'])('lifting early (%s) does not show it', async (end) => {
    await render(
      <Tooltip content="Mark as seen">
        <RNText>child</RNText>
      </Tooltip>,
    );
    await fireEvent(screen.getByText('child').parent!, 'touchStart');
    await fireEvent(screen.getByText('child').parent!, end);
    await act(async () => jest.advanceTimersByTime(600));
    expect(screen.queryByText('Mark as seen')).toBeNull();
  });

  test('unmounting cancels a pending touch timer', async () => {
    const { unmount } = await render(
      <Tooltip content="Mark as seen">
        <RNText>child</RNText>
      </Tooltip>,
    );
    await fireEvent(screen.getByText('child').parent!, 'touchStart');
    await unmount();
    await act(async () => jest.advanceTimersByTime(1000));
  });
});
