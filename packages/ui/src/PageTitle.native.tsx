import { View } from 'react-native';
import type { PageTitleProps } from './PageTitle.types';
import { Text } from './native/Text';
import { useTheme } from './native/theme';

export type { PageTitleProps };

const GAP = { phone: 14, tablet: 16, desktop: 18 } as const;

/** What a list page opens with (PageTitle.tsx): its name, a heading, and a sentence under it. */
export function PageTitle({ title, intro }: PageTitleProps) {
  const t = useTheme();
  return (
    <View style={{ gap: GAP[t.step] }}>
      <Text token="display" family="serif" accessibilityRole="header">
        {title}
      </Text>
      {!!intro && (
        <Text token="lede" family="serif">
          {intro}
        </Text>
      )}
    </View>
  );
}
