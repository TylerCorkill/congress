import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { partyOf, type BadgeProps, type PartyKey, type PartyProps, type PillProps, type PillTone, type VotePosition, type VoteTagProps } from './Pill.types';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';
import type { ColorToken, TypeToken } from './tokens.generated';

// Native Pill, Party, VoteTag and Badge (Pill.tsx): the same tones, radii and paddings.
// Tags read as their text; they don't grow past maxScale.tag under Dynamic Type.
export { partyOf };
export type { BadgeProps, PartyKey, PartyProps, PillProps, PillTone, VotePosition, VoteTagProps };
type Styled = { style?: StyleProp<ViewStyle> };

function Tag({
  bg,
  fg,
  token,
  weight,
  radius,
  px,
  py,
  children,
  style,
}: {
  bg: ColorToken;
  fg: ColorToken;
  token: TypeToken;
  weight: 600 | 700;
  radius: number;
  px: number;
  py: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View style={[{ alignSelf: 'flex-start', backgroundColor: t.colors[bg], borderRadius: radius, paddingHorizontal: px, paddingVertical: py }, style]}>
      <Text token={token} weight={weight} tone={fg} numberOfLines={1} maxFontSizeMultiplier={maxScale.tag}>
        {children}
      </Text>
    </View>
  );
}

const PILL: Record<PillTone, [ColorToken, ColorToken]> = {
  neutral: ['surface2', 'muted'],
  passed: ['accentSoft', 'accent'],
  president: ['indSoft', 'ind'],
  law: ['successSoft', 'success'],
  bad: ['dangerSoft', 'danger'],
};

/** A bill's stage, or any short status. Nothing without children. */
export function Pill({ tone = 'neutral', children, style }: PillProps & Styled) {
  const t = useTheme();
  if (!children) return null;
  const [bg, fg] = PILL[tone];
  return (
    <Tag bg={bg} fg={fg} token="small" weight={600} radius={999} px={t.spacing.pillX} py={t.spacing.pillY} style={style}>
      {children}
    </Tag>
  );
}

const PARTY: Record<PartyKey, [ColorToken, ColorToken]> = { D: ['demSoft', 'dem'], R: ['repSoft', 'rep'], I: ['indSoft', 'ind'] };

/** Party tag: D-OR, R, I. */
export function Party({ party, children, style }: PartyProps & Styled) {
  const t = useTheme();
  const [bg, fg] = PARTY[partyOf(party)];
  return (
    <Tag bg={bg} fg={fg} token="caption" weight={700} radius={t.radii.tag} px={t.spacing.tagX} py={t.spacing.tagY} style={style}>
      {children ?? party}
    </Tag>
  );
}

const VOTE: Record<VotePosition, [ColorToken, ColorToken]> = {
  Yes: ['yesSoft', 'yes'],
  No: ['noSoft', 'no'],
  Present: ['surface2', 'muted'],
  'Not Voting': ['surface2', 'muted'],
};

/** How a member voted. */
export function VoteTag({ vote, children, style }: VoteTagProps & Styled) {
  const t = useTheme();
  const [bg, fg] = VOTE[vote];
  return (
    <Tag bg={bg} fg={fg} token="caption" weight={700} radius={t.radii.tag} px={t.spacing.tagX} py={t.spacing.tagY} style={style}>
      {children ?? vote}
    </Tag>
  );
}

/** Small count marker (e.g. a number of new items). */
export function Badge({ children, style }: BadgeProps & Styled) {
  return (
    <Tag bg="danger" fg="onAccent" token="caption" weight={700} radius={999} px={6} py={1} style={[{ minWidth: 18, alignItems: 'center' }, style]}>
      {children}
    </Tag>
  );
}
