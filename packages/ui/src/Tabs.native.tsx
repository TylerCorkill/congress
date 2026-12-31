import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text as RNText, View, type LayoutRectangle, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { countOf, type TabCommonProps, type TabKey, type TabListCommonProps, type TabPanelCommonProps, type TabsCommonProps } from './Tabs.types';
import { label, textOf } from './native/label';
import { useFocusRing } from './native/Text';
import { maxScale, num, useTheme } from './native/theme';

// Native tabs with the web's API (Tabs.tsx): a horizontally scrolling strip of tabs
// (role tablist / tab, selected state) that keeps the selected tab in view, and only the
// selected TabPanel rendered. Scrolling doesn't animate. The strip's bottom line is a border on the strip itself and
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
  // Keep the selected tab in view (it may be past the edge on a phone). On mount the tabs
  // and the strip haven't laid out yet, and counts can widen labels later, so this runs again
  // as layouts arrive, until the reader scrolls the strip; a new selection starts it again.
  const byHand = useRef(false);
  const reveal = () => {
    const r = selected == null ? undefined : layouts.current.get(selected);
    if (r && width.current && !byHand.current) scroller.current?.scrollTo({ x: Math.max(0, r.x + r.width / 2 - width.current / 2), animated: false });
  };
  useEffect(() => {
    byHand.current = false;
    reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new selection starts it again
  }, [selected]);
  const onTabLayout = (id: TabKey, r: LayoutRectangle) => {
    layouts.current.set(id, r);
    if (id === selected) reveal();
  };
  return (
    <StripContext value={{ onTabLayout }}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel={ariaLabel}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
          reveal();
        }}
        onContentSizeChange={reveal}
        onScrollBeginDrag={() => (byHand.current = true)}
        style={[{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: t.colors.borderStrong }, style]}
        contentContainerStyle={{ paddingHorizontal: 8, gap: 24 }}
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
  const suffix = count == null ? null : `, ${countOf(count)}`;
  const text = [num, { color: off ? t.colors.muted : t.colors.text }];
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on, disabled: off }}
      testID={`tab-${id}`}
      disabled={off}
      accessibilityLabel={name ? name + (suffix ?? '') : undefined}
      onPress={() => select(id)}
      onLayout={(e) => onTabLayout(id, e.nativeEvent.layout)}
      {...focus.handlers}
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 50,
          paddingTop: 12,
          paddingBottom: 9,
          borderBottomWidth: 3,
          borderBottomColor: on ? t.colors.accent : 'transparent',
        },
        focus.ring && { ...focus.ring, outlineOffset: -3 },
      ]}
    >
      {({ pressed }) => (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {label([children, suffix], [t.text(on ? 'bodyStrong' : 'body'), ...text, pressed && !on && { textDecorationLine: 'underline' }], maxScale.control)}
          </View>
          {/* A hidden bold copy holds the width, so tabs don't move when the selection does. */}
          <RNText
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            maxFontSizeMultiplier={maxScale.control}
            numberOfLines={1}
            style={[t.text('bodyStrong'), num, { height: 0, opacity: 0 }]}
          >
            {name + (suffix ?? '')}
          </RNText>
        </>
      )}
    </Pressable>
  );
}

export function TabPanel({ id, children, style }: TabPanelProps) {
  const { selected } = useContext(TabsContext);
  if (selected !== id) return null;
  return <View style={style}>{children}</View>;
}
