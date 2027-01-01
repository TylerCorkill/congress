import { Pressable, View } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { countName, countText, WIDEST_COUNT, type Count, type CountListProps } from './CountList.types';
import { openHref } from './RecordList.native';
import { Text, useFocusRing } from './native/Text';
import { MIN_TOUCH, useTheme } from './native/theme';

export type { Count, CountListProps };

/** Labels with serif numbers, a line over each, for a Frame (CountList.tsx). */
export function CountList({ counts }: CountListProps) {
  const t = useTheme();
  if (!counts.length) return null;
  const linked = counts.some((c) => c.href);
  return (
    <View role={linked ? 'list' : undefined}>
      {counts.map((c) =>
        linked ? (
          <CountLink key={c.label} {...c} />
        ) : (
          // One stop for a screen reader: the label, then its number. It wraps with large text.
          <View
            key={c.label}
            testID={c.testID}
            accessible
            style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 16, paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.colors.border }}
          >
            <Text style={{ flexShrink: 1 }}>{c.label}</Text>
            <Text token="figureSm" family="serif" num style={{ marginLeft: 'auto' }}>
              {countText(c.value ?? '')}
            </Text>
          </View>
        ),
      )}
    </View>
  );
}

// The whole row is the link, with room for its number whether or not it is known yet. The
// number drops under the label where the two don't fit side by side, never breaking a word.
function CountLink(c: Count) {
  const t = useTheme();
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <View role="listitem" style={{ borderTopWidth: 1, borderTopColor: t.colors.border }}>
      <Pressable
        testID={c.testID}
        accessibilityRole="link"
        accessibilityLabel={countName(c)}
        onPress={() => openHref(c.href!, nav.push)}
        {...focus.handlers}
        style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, minHeight: MIN_TOUCH, paddingVertical: 11 }, focus.ring]}
      >
        {({ pressed }) => (
          <>
            {/* no shrinking: Android would squeeze a word apart rather than drop the number */}
            <Text style={[{ flexGrow: 1, flexShrink: 0, maxWidth: '100%' }, pressed && { textDecorationLine: 'underline' }]}>{c.label}</Text>
            <View style={{ marginLeft: 'auto' }}>
              {/* the widest count, unseen, holds the place */}
              <Text token="figureSm" family="serif" num style={{ opacity: 0 }}>
                {WIDEST_COUNT}
              </Text>
              <Text token="figureSm" family="serif" num style={{ position: 'absolute', right: 0, top: 0 }}>
                {countText(c.value ?? '')}
              </Text>
            </View>
          </>
        )}
      </Pressable>
    </View>
  );
}
