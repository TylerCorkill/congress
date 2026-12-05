// Helpers for the mobile app's component tests.

type Instance = { props: Record<string, unknown> };
type ScreenLike = { container: { queryAll(predicate: (i: Instance) => boolean): Instance[] } };

/**
 * Presses in (and out) every Pressable currently rendered, so the `style={({ pressed }) => ...}` functions
 * run for both states. Pass RNTL's `screen` and `fireEvent`.
 */
export async function pressInAll(screen: ScreenLike, fireEvent: (el: never, name: string, ...args: unknown[]) => unknown): Promise<number> {
  const all = screen.container.queryAll((i) => typeof i.props.onResponderGrant === 'function');
  for (const el of all) {
    // The responder events are what flip Pressable's `pressed` (onPressIn alone doesn't).
    const event = { persist() {}, currentTarget: { measure() {}, measureInWindow() {} }, target: {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: Date.now() } };
    await fireEvent(el as never, 'responderGrant', event);
    await fireEvent(el as never, 'responderRelease', event);
  }
  return all.length;
}

type Tree = { container: { queryAll(predicate: (i: { props: Record<string, unknown> }) => boolean): { props: Record<string, unknown> }[] } };

/** Calls the pull-to-refresh handler and the scroll-begin-drag handler of every scroll view rendered. */
export async function scrollAndRefresh(screen: Tree, act: (fn: () => void) => Promise<unknown>): Promise<void> {
  const call = (name: string, get: (p: Record<string, unknown>) => unknown) =>
    screen.container.queryAll((i) => typeof get(i.props) === 'function').map((i) => get(i.props) as () => void);
  const handlers = [
    ...call('onScrollBeginDrag', (p) => p.onScrollBeginDrag),
    ...call('onRefresh', (p) => (p.refreshControl as { props?: { onRefresh?: unknown } } | undefined)?.props?.onRefresh),
  ];
  for (const h of handlers) await act(() => h());
}

type FireLike = { press: (el: never) => unknown } & ((el: never, name: string, ...a: unknown[]) => unknown);

/**
 * Taps every pressable currently rendered (once, in order), then types into every text input.
 * Used to sweep a screen's handlers after its states have been asserted; a handler that unmounts
 * the element it was tapped on is fine. Returns how many were tapped.
 */
export async function tapAll(screen: Tree, fireEvent: FireLike, opts: { text?: string; skip?: RegExp } = {}): Promise<number> {
  const pressables = () => screen.container.queryAll((i) => typeof i.props.onResponderGrant === 'function' && i.props.disabled !== true);
  const total = pressables().length;
  let n = 0;
  // Re-query before each tap: a tap may re-render (or remove) what comes after it.
  for (let i = 0; i < total; i++) {
    const el = pressables()[i];
    if (!el) break;
    const label = String(el.props.accessibilityLabel ?? el.props.testID ?? '');
    if (opts.skip?.test(label)) continue;
    try {
      await fireEvent.press(el as never);
      n++;
    } catch {
      // unmounted by an earlier tap
    }
  }
  const inputs = screen.container.queryAll((i) => typeof i.props.onChangeText === 'function');
  for (const el of inputs) {
    try {
      await fireEvent(el as never, 'changeText', opts.text ?? 'zz');
      await fireEvent(el as never, 'submitEditing');
    } catch {
      // gone
    }
  }
  await selectEach(screen, fireEvent);
  return n;
}

/**
 * Opens every Select/ComboBox (role `combobox`) and picks each option it offers in turn, so the screen's
 * `onChange` handlers run. Options are the buttons that appear in the sheet (other than "Close").
 */
export async function selectEach(screen: Tree, fireEvent: FireLike, opts: { limit?: number } = {}): Promise<number> {
  const isPressable = (i: { props: Record<string, unknown> }) => typeof i.props.onResponderGrant === 'function';
  const combos = screen.container.queryAll((i) => i.props.accessibilityRole === 'combobox' && isPressable(i));
  let picked = 0;
  for (const c of combos) {
    for (let k = 0; k < (opts.limit ?? 2); k++) {
      try {
        const before = new Set(screen.container.queryAll(isPressable));
        await fireEvent.press(c as never);
        const options = screen.container
          .queryAll(isPressable)
          .filter((e) => !before.has(e) && e.props.accessibilityRole === 'button' && e.props.accessibilityLabel !== 'Close');
        const option = k === 0 ? options[options.length - 1] : options[0];
        if (!option) break;
        await fireEvent.press(option as never);
        picked++;
      } catch {
        break;
      }
    }
  }
  return picked;
}

const responderEvent = () => ({ persist() {}, currentTarget: { measure() {}, measureInWindow() {} }, target: {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: Date.now() } });

/** Puts a finger down on one Pressable (so its `pressed` style applies) and leaves it down; `releasePress` lifts it. */
export async function holdPress(fireEvent: FireLike, el: unknown): Promise<void> {
  await fireEvent(el as never, 'responderGrant', responderEvent());
}

export async function releasePress(fireEvent: FireLike, el: unknown): Promise<void> {
  await fireEvent(el as never, 'responderRelease', responderEvent());
}
