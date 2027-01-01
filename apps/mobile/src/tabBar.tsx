import { Platform, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarButtonProps, BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { PlatformPressable } from 'expo-router/react-navigation';
import { useTheme } from './theme';

// The look of the tab bar (app/(tabs)/_layout.tsx). The current tab is marked by a bar
// along its top edge and a bold label as well as by colour.

/** The bar's height without the bottom inset when labels sit below the icons. */
export const TALL_TAB_BAR = 58;
const MARK = 3;

type LabelProps = Parameters<Extract<BottomTabNavigationOptions['tabBarLabel'], (props: never) => unknown>>[0];

// The bold label, invisible, sizes the box, so nothing moves when a tab becomes current;
// the label that shows is drawn over it.
function TabLabel({ focused, color, position, children }: LabelProps) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  // iOS shows the large content viewer on a long press in place of font scaling. A fifth of
  // a narrow phone has no room for "Members" any larger than its own size.
  const scaling = { numberOfLines: 1, allowFontScaling: Platform.OS !== 'ios', maxFontSizeMultiplier: width < 380 ? 1 : 1.2 };
  return (
    // Beside the icon, the margins the built-in label has.
    <View style={position === 'beside-icon' ? { marginStart: 5, marginEnd: 12 } : undefined}>
      <Text {...scaling} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[t.text('chart', { weight: 700 }), { opacity: 0 }]}>
        {children}
      </Text>
      <Text {...scaling} style={[t.text('chart', { weight: focused ? 700 : 400 }), { color, position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center' }]}>
        {children}
      </Text>
    </View>
  );
}

// The built-in button plus the bar, which lies over the tab and takes no room.
function TabButton({ children, style, ...props }: BottomTabBarButtonProps) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  return (
    // Below 360pt a fifth of the screen less the built-in padding cuts "Members" short.
    <PlatformPressable {...props} style={width < 360 ? [style, { paddingHorizontal: 0 }] : style}>
      {props['aria-selected'] ? (
        <View testID="tab-mark" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: MARK, backgroundColor: t.colors.accent }} />
      ) : null}
      {children}
    </PlatformPressable>
  );
}

export function useTabBarOptions(): BottomTabNavigationOptions {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Expo Router's own rule for putting labels beside the icons (five tabs): tablet widths
  // and landscape. Its height stays there; below the icons the built-in 49 is too short.
  // A custom height has to add the bottom inset itself.
  const beside = width >= 768 || width > height;
  return {
    tabBarActiveTintColor: t.colors.accent,
    tabBarInactiveTintColor: t.colors.muted,
    tabBarStyle: {
      backgroundColor: t.colors.surface,
      borderTopColor: t.colors.border,
      borderTopWidth: 1,
      elevation: 0,
      ...(beside ? null : { height: TALL_TAB_BAR + insets.bottom }),
    },
    tabBarLabel: (props) => <TabLabel {...props} />,
    tabBarButton: (props) => <TabButton {...props} />,
  };
}
