import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { Image } from 'expo-image';
import { hasActions, heroTitleSize, portraitAlt, type RecordHeroProps } from './RecordHero.types';
import { FocusRingColor } from './native/ringColor';
import { Text } from './native/Text';
import { useTheme } from './native/theme';

// Native RecordHero (RecordHero.tsx): the same band, type and spacing from the tokens.
// Controls inside it take an on-masthead focus ring through FocusRingColor.
export type { RecordHeroProps };

// The picture's width by layout step; 4:5, and it doesn't grow with the system text size.
const PORTRAIT = { phone: 130, tablet: 150, desktop: 170 } as const;

export function RecordHero({ portrait, ...props }: RecordHeroProps) {
  return portrait?.url ? <PortraitBand key={portrait.url} {...props} url={portrait.url} name={portrait.name} /> : <Band {...props} />;
}

// Android cuts the serif's descenders off where a line height is tighter than the font's own,
// as the title's is. The font's own line height keeps them.
const ownLines = () => (Platform.OS === 'android' ? ({ lineHeight: undefined } as const) : null);

// Holds the one bit of state, so a band without a portrait has none.
function PortraitBand({ url, name, ...props }: Omit<RecordHeroProps, 'portrait'> & { url: string; name: string }) {
  const t = useTheme();
  const [failed, setFailed] = useState(false);
  const width = PORTRAIT[t.step];
  const picture = failed ? null : (
    <View style={{ borderWidth: 1, borderColor: t.colors.goldRule, padding: 4 }}>
      <Image
        source={{ uri: url }}
        style={{ width, height: width * 1.25 }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={url}
        onError={() => setFailed(true)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={portraitAlt(name)}
      />
    </View>
  );
  return <Band {...props} picture={picture} />;
}

function Band({ number, title, status, actions, picture }: Omit<RecordHeroProps, 'portrait'> & { picture?: ReactNode }) {
  const t = useTheme();
  const size = heroTitleSize(title);
  const gutter = { phone: 16, tablet: 32, desktop: 40 }[t.step];
  // the web's max-w-[24em] / [34em]: measured in the line's own type size
  const em = (token: 'body' | 'standfirst' | typeof size, n: number) => n * (t.text(token).fontSize as number);
  // beside a picture from 700 the text is on the left; otherwise everything is centred
  const beside = !!picture && t.step !== 'phone';
  const align = beside ? 'flex-start' : 'center';
  const textAlign = beside ? 'left' : 'center';
  const body = (
    <>
      <View style={{ alignSelf: 'stretch', alignItems: align, gap: 16 }}>
        {number ? (
          <Text tone="onMasthead" style={{ maxWidth: em('body', 24), textAlign }}>
            {number}
          </Text>
        ) : null}
        <Text token={size} family="serif" tone="onMasthead" accessibilityRole="header" style={[{ maxWidth: em(size, 24), textAlign }, ownLines()]}>
          {title}
        </Text>
        {status ? (
          <Text tone="onMasthead" style={[t.text('standfirst', { family: 'serif', italic: true }), { maxWidth: em('standfirst', 34), textAlign }]}>
            {status}
          </Text>
        ) : null}
      </View>
      {hasActions(actions) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: align, gap: 12 }}>{actions}</View>}
    </>
  );
  return (
    <FocusRingColor.Provider value={t.colors.onMasthead}>
      <View style={{ backgroundColor: t.colors.band }}>
        <View
          style={{
            width: '100%',
            maxWidth: 1200,
            alignSelf: 'center',
            alignItems: 'center',
            ...(beside && { flexDirection: 'row', justifyContent: 'center' }),
            gap: beside ? 40 : 20,
            paddingHorizontal: gutter,
            paddingVertical: t.step === 'desktop' ? 48 : 40,
          }}
        >
          {picture ? (
            <>
              {picture}
              <View style={[{ gap: 20, alignItems: align }, beside ? { flexShrink: 1 } : { alignSelf: 'stretch' }]}>{body}</View>
            </>
          ) : (
            body
          )}
        </View>
      </View>
    </FocusRingColor.Provider>
  );
}
