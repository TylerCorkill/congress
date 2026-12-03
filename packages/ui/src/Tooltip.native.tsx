import { cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, Pressable, View, useWindowDimensions, type HostInstance, type LayoutRectangle } from 'react-native';
import { Text } from './native/Text';
import { textOf } from './native/label';
import { useTheme } from './native/theme';
import type { TooltipCommonProps, TooltipPlacement } from './Tooltip.types';

// A short hint on a control. Touch has no hover, so a long press shows it (the control's
// own tap still works), and a tap anywhere or a few seconds hide it. Screen readers get
// the hint as the control's accessibilityHint instead (passed down to the child).
//
//   <Tooltip content="Mark as seen"><Button variant="quiet">✓ Seen</Button></Tooltip>
export type TooltipProps = TooltipCommonProps;
export type { TooltipPlacement };

const SHOW_FOR_MS = 3000;
const GAP = 8;
const MAX_WIDTH = 320;

export function Tooltip({ content, children, placement = 'top', delay = 500 }: TooltipProps) {
  const t = useTheme();
  const win = useWindowDimensions();
  const [anchor, setAnchor] = useState<HostInstance | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [at, setAt] = useState<LayoutRectangle | null>(null);
  const [bubble, setBubble] = useState<{ width: number; height: number } | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  useEffect(() => {
    if (!at) return;
    const hide = setTimeout(() => setAt(null), SHOW_FOR_MS);
    return () => clearTimeout(hide);
  }, [at]);

  const show = () =>
    anchor?.measureInWindow((x, y, width, height) => {
      setBubble(null);
      setAt({ x, y, width, height });
      AccessibilityInfo.announceForAccessibility(textOf(content));
    });

  const hint = textOf(content);
  // Our native controls take onLongPress (so a long press doesn't also press them); the
  // touch timer below covers any other child.
  const child = isValidElement<{ accessibilityHint?: string; onLongPress?: () => void }>(children)
    ? cloneElement(children, { accessibilityHint: hint || undefined, onLongPress: show })
    : children;

  // Where the bubble goes: beside the anchor on the requested side, kept on screen.
  let pos: { left: number; top: number } | null = null;
  if (at && bubble) {
    const side: TooltipPlacement =
      placement === 'top' && at.y - bubble.height - GAP < 0 ? 'bottom' : placement === 'bottom' && at.y + at.height + bubble.height + GAP > win.height ? 'top' : placement;
    const cx = at.x + at.width / 2 - bubble.width / 2;
    const cy = at.y + at.height / 2 - bubble.height / 2;
    const raw =
      side === 'top'
        ? { left: cx, top: at.y - bubble.height - GAP }
        : side === 'bottom'
          ? { left: cx, top: at.y + at.height + GAP }
          : side === 'left'
            ? { left: at.x - bubble.width - GAP, top: cy }
            : { left: at.x + at.width + GAP, top: cy };
    pos = { left: Math.min(Math.max(8, raw.left), win.width - bubble.width - 8), top: Math.max(8, raw.top) };
  }

  return (
    <View
      ref={setAnchor}
      collapsable={false}
      style={{ alignSelf: 'flex-start' }}
      onTouchStart={() => {
        clear();
        timer.current = setTimeout(show, delay);
      }}
      onTouchEnd={clear}
      onTouchCancel={clear}
      onTouchMove={clear}
    >
      {child}
      <Modal visible={!!at} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setAt(null)}>
        <Pressable accessibilityLabel="Hide hint" style={{ flex: 1 }} onPress={() => setAt(null)}>
          <View
            onLayout={(e) => !bubble && setBubble({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
            style={[
              {
                position: 'absolute',
                maxWidth: Math.min(MAX_WIDTH, win.width - 16),
                left: pos?.left ?? 0,
                top: pos?.top ?? 0,
                opacity: pos ? 1 : 0,
                backgroundColor: t.colors.navy,
                borderRadius: t.radii.control,
                paddingHorizontal: 10,
                paddingVertical: 6,
              },
              t.shadow.pop,
            ]}
          >
            <Text token="small" tone="onNavy">
              {content}
            </Text>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
