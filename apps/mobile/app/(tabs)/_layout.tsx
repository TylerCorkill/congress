import type { ComponentProps } from 'react';
import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTheme } from '~/theme';
import type { TabKey } from '~/navigation';

// The tab bar: five tabs, each a stack (./(bills,members,votes,browse,search)/_layout.tsx).
// The web's six sections (@congress/core/sections) map onto them: Bills, Members and Votes
// are their own tabs; Committees, Senate and Record live in Browse, the /browse hub of every
// collection grouped by section; Search is the masthead's search box. Five fit a phone's
// tab bar without a "More" overflow, and the same five serve tablets.
type Symbol = ComponentProps<typeof SymbolView>['name'];
const TAB: Record<TabKey, { title: string; icon: Symbol }> = {
  bills: { title: 'Bills', icon: { ios: 'doc.text', android: 'description', web: 'description' } },
  members: { title: 'Members', icon: { ios: 'person.2', android: 'groups', web: 'groups' } },
  votes: { title: 'Votes', icon: { ios: 'checkmark.square', android: 'how_to_vote', web: 'how_to_vote' } },
  browse: { title: 'Browse', icon: { ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view' } },
  search: { title: 'Search', icon: { ios: 'magnifyingglass', android: 'search', web: 'search' } },
};

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.accent,
        tabBarInactiveTintColor: t.colors.muted,
        tabBarStyle: { backgroundColor: t.colors.surface, borderTopColor: t.colors.border },
        tabBarLabelStyle: t.text('caption', { weight: 500 }),
        // Leaving a tab and coming back keeps its stack, like browser tabs.
        popToTopOnBlur: false,
      }}
    >
      {(Object.keys(TAB) as TabKey[]).map((key) => (
        <Tabs.Screen
          key={key}
          name={`(${key})`}
          options={{
            title: TAB[key].title,
            tabBarAccessibilityLabel: TAB[key].title,
            tabBarIcon: ({ color, size }) => <SymbolView name={TAB[key].icon} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
