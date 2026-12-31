import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigator } from '@congress/core/nav';
import { pagerState, type PagerProps } from './Pager.types';
import { Text, useFocusRing } from './native/Text';
import { maxScale, MIN_TOUCH, useTheme } from './native/theme';

// Native Pager (Pager.tsx): the links go through the app's Navigator with { scroll: false }.
export type { PagerProps };

function PageLink({ text, href }: { text: string; href: string }) {
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => nav.push(href, { scroll: false })}
      {...focus.handlers}
      style={({ pressed }) => [{ minHeight: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }, focus.ring]}
    >
      <Text token="bodyStrong" tone="accent" style={{ textDecorationLine: 'underline' }} maxFontSizeMultiplier={maxScale.control}>
        {text}
      </Text>
    </Pressable>
  );
}

export function Pager({ offset, size, total, hrefFor, labels = ['Previous page', 'Next page'], 'aria-label': ariaLabel = 'Pages', style }: PagerProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const state = pagerState(offset, size, total);
  if (!state) return null;
  const { count, previous, next } = state;
  return (
    <View accessibilityLabel={ariaLabel} style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.spacing.unit * 4 }, style]}>
      <Text tone="muted" num>
        {count}
      </Text>
      <View style={{ marginLeft: 'auto', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: t.spacing.unit * 6 }}>
        {previous !== undefined && <PageLink text={labels[0]} href={hrefFor(previous)} />}
        {next !== undefined && <PageLink text={labels[1]} href={hrefFor(next)} />}
      </View>
    </View>
  );
}
