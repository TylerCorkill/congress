import { useWindowDimensions, View } from 'react-native';
import type { PageTitleProps } from './PageTitle.types';
import { Text } from './native/Text';
import { textCap, useTheme } from './native/theme';

export type { PageTitleProps };

const GAP = { phone: 14, tablet: 16, desktop: 18 } as const;
const GUTTER = { phone: 16, tablet: 32, desktop: 40 } as const;
/** About how wide a letter of the title's serif is, as a share of the font size. */
const LETTER = 0.55;

/** What a list page opens with (PageTitle.tsx): its name, a heading, and a sentence under it. */
export function PageTitle({ title, intro }: PageTitleProps) {
  const t = useTheme();
  const { width, fontScale } = useWindowDimensions();
  // Android breaks a word that is wider than its line, so where the longest one would be (a
  // narrow phone, large text) the whole title is drawn smaller.
  const size = t.text('display', { family: 'serif' }).fontSize!;
  const fit = Math.floor((width - 2 * GUTTER[t.step]) / (Math.max(...title.split(' ').map((w) => w.length)) * LETTER));
  const fitted = size * Math.min(fontScale, textCap(size, t.step)) > fit;
  return (
    <View style={{ gap: GAP[t.step] }}>
      <Text
        token="display"
        family="serif"
        accessibilityRole="header"
        maxFontSizeMultiplier={fitted ? 1 : undefined}
        style={fitted && { fontSize: fit, lineHeight: Math.round(fit * 1.2) }}
      >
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
