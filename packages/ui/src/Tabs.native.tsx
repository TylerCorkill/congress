import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type LayoutRectangle, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import type { TabCommonProps, TabKey, TabListCommonProps, TabPanelCommonProps, TabsCommonProps } from './Tabs.types';
import { label, textOf } from './native/label';
import { Text, useFocusRing } from './native/Text';
import { maxScale, num, useTheme } from './native/theme';

// Native tabs with the web's API (Tabs.tsx): a horizontally scrolling strip of tabs
// (role tablist / tab, selected state) that keeps the selected tab in view, and only the
// selected TabPanel rendered. The strip's bottom line is a border on the strip itself and
// the selected tab's underline sits inside the tab, so nothing overflows vertically (#18).
//
//   <Tabs selectedKey={tab} onSelectionChange={setTab}>
//     <TabList aria-label="Bill"><Tab id="actions" count={82}>Actions</Tab>…</TabList>
//     <TabPanel id="actions">…</TabPanel>
//   </Tabs>
export type { TabKey };
export type TabsProps = TabsCommonProps & { style?: StyleProp<ViewStyle> };
export type TabListProps = TabListCommonProps & { style?: StyleProp<ViewStyle> };
export type TabProps = TabCommonProps;
export type TabPanelProps = TabPanelCommonProps & { style?: StyleProp<ViewStyle> };

type Ctx = { selected: TabKey | undefined; select: (k: TabKey) => void; disabled: Set<TabKey> };
const TabsContext = createContext<Ctx>({ selected: undefined, select: () => {}, disabled: new Set() });

// The first Tab's id in a tree (React Aria selects it when nothing else is).
function firstTabId(node: ReactNode, depth = 0): TabKey | undefined {
  if (depth > 6) return undefined;
  for (const c of Children.toArray(node)) {
    if (!isValidElement<{ id?: TabKey; children?: ReactNode }>(c)) continue;
    if (c.type === Tab && c.props.id != null) return c.props.id;
    const inner = firstTabId(c.props.children, depth + 1);
    if (inner != null) return inner;
  }
  return undefined;
}

export function Tabs({ selectedKey, defaultSelectedKey, onSelectionChange, disabledKeys, children, style }: TabsProps) {
  const [own, setOwn] = useState<TabKey | undefined>(defaultSelectedKey);
  const selected = selectedKey ?? own ?? firstTabId(children);
  const select = (k: TabKey) => {
    if (k === selected) return;
    setOwn(k);
    onSelectionChange?.(k);
  };
  return (
    <TabsContext value={{ selected, select, disabled: new Set(disabledKeys ?? []) }}>
      <View style={style}>{children}</View>
    </TabsContext>
  );
}

type StripCtx = { onTabLayout: (id: TabKey, r: LayoutRectangle) => void };
const StripContext = createContext<StripCtx>({ onTabLayout: () => {} });

export function TabList({ 'aria-label': ariaLabel, children, style }: TabListProps) {
  const t = useTheme();
  const { selected } = useContext(TabsContext);
  const scroller = useRef<ScrollViewInstance>(null);
  const layouts = useRef(new Map<TabKey, LayoutRectangle>());
  const width = useRef(0);
  // Keep the selected tab in view (it may be past the edge on a phone).
  useEffect(() => {
    const r = selected == null ? undefined : layouts.current.get(selected);
    if (r && scroller.current) scroller.current.scrollTo({ x: Math.max(0, r.x + r.width / 2 - width.current / 2), animated: true });
  }, [selected]);
  return (
    <StripContext value={{ onTabLayout: (id, r) => layouts.current.set(id, r) }}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel={ariaLabel}
        onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
        style={[{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: t.colors.border }, style]}
        contentContainerStyle={{ paddingHorizontal: 8, gap: 2 }}
      >
        {children}
      </ScrollView>
    </StripContext>
  );
}

export function Tab({ id, count, children }: TabProps) {
  const t = useTheme();
  const { selected, select, disabled } = useContext(TabsContext);
  const { onTabLayout } = useContext(StripContext);
  const focus = useFocusRing();
  const on = selected === id;
  const off = disabled.has(id);
  const name = textOf(children);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on, disabled: off }}
      testID={`tab-${id}`}
      disabled={off}
      accessibilityLabel={name ? (count != null ? `${name}, ${textOf(count)}` : name) : undefined}
      onPress={() => select(id)}
      onLayout={(e) => onTabLayout(id, e.nativeEvent.layout)}
      {...focus.handlers}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 46,
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 10,
          borderBottomWidth: 2,
          borderBottomColor: on ? t.colors.accent : 'transparent',
          opacity: off ? 0.5 : pressed && !on ? 0.7 : 1,
        },
        focus.ring && { ...focus.ring, outlineOffset: -2 },
      ]}
    >
      {label(children, [t.text('control', { weight: on ? 600 : 400 }), { color: on ? t.colors.text : t.colors.muted }], maxScale.control)}
      {count != null && (
        <View style={{ borderRadius: 999, backgroundColor: t.colors.surface2, paddingHorizontal: 8 }}>
          <Text token="small" tone="muted" style={num} maxFontSizeMultiplier={maxScale.control}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function TabPanel({ id, children, style }: TabPanelProps) {
  const { selected } = useContext(TabsContext);
  if (selected !== id) return null;
  return <View style={style}>{children}</View>;
}
