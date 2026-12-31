import { View } from 'react-native';
import { hasActions, heroTitleSize, type RecordHeroProps } from './RecordHero.types';
import { FocusRingColor } from './native/ringColor';
import { Text } from './native/Text';
import { useTheme } from './native/theme';

// Native RecordHero (RecordHero.tsx): the same band, type and spacing from the tokens.
// Controls inside it take an on-masthead focus ring through FocusRingColor.
export type { RecordHeroProps };

export function RecordHero({ number, title, status, actions }: RecordHeroProps) {
  const t = useTheme();
  const size = heroTitleSize(title);
  const gutter = { phone: 16, tablet: 32, desktop: 40 }[t.step];
  // the web's max-w-[24em] / [34em]: measured in the line's own type size
  const em = (token: 'body' | 'standfirst' | typeof size, n: number) => n * (t.text(token).fontSize as number);
  return (
    <FocusRingColor.Provider value={t.colors.onMasthead}>
      <View style={{ backgroundColor: t.colors.band }}>
        <View
          style={{
            width: '100%',
            maxWidth: 1200,
            alignSelf: 'center',
            alignItems: 'center',
            gap: 20,
            paddingHorizontal: gutter,
            paddingVertical: t.step === 'desktop' ? 48 : 40,
          }}
        >
          <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 16 }}>
            {number ? (
              <Text tone="onMasthead" style={{ maxWidth: em('body', 24), textAlign: 'center' }}>
                {number}
              </Text>
            ) : null}
            <Text token={size} family="serif" tone="onMasthead" accessibilityRole="header" style={{ maxWidth: em(size, 24), textAlign: 'center' }}>
              {title}
            </Text>
            {status ? (
              <Text tone="onMasthead" style={[t.text('standfirst', { family: 'serif', italic: true }), { maxWidth: em('standfirst', 34), textAlign: 'center' }]}>
                {status}
              </Text>
            ) : null}
          </View>
          {hasActions(actions) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>{actions}</View>}
        </View>
      </View>
    </FocusRingColor.Provider>
  );
}
