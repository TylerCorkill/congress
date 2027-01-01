import { Pressable, useWindowDimensions, View } from 'react-native';
import type { FrontLead, FrontStory } from '@congress/core/views/frontPage';
import { useNavigator } from '@congress/core/nav';
import { heroTitleSize, PartyVoteTable } from '@congress/ui';
import { MIN_TOUCH, Text, useFocusRing, useTheme } from '@congress/ui/native';
import type { TypeToken } from '@congress/ui/tokens';
import { STACK_FROM } from './kit';

// The front page above the Bills list: what Congress just did, as the web draws it
// (apps/web/components/views/bills/FrontPage.tsx). Its data and words come from useFrontPage
// (@congress/core/views/frontPage), through useBillsView.

// Headlines grow with the system text size without a limit (0: React Native's "no cap").
const UNLIMITED = 0;
// Under this width the party table's columns can't hold "Not voting" at a larger text size.
const NARROW = 360;

/** A headline that opens its bill: one link, at least 44pt tall. */
function Headline({ story, token }: { story: FrontStory; token: TypeToken }) {
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => nav.push(story.href)}
      {...focus.handlers}
      style={({ pressed }) => [{ minHeight: MIN_TOUCH, justifyContent: 'center', opacity: pressed ? 0.6 : 1 }, focus.ring]}
    >
      <Text token={token} family="serif" maxFontSizeMultiplier={UNLIMITED}>
        {story.headline}
      </Text>
    </Pressable>
  );
}

// The bill's title in full, under a headline that names it by number.
function Detail({ story }: { story: FrontStory }) {
  return story.detail ? (
    <Text token="reading" family="serif">
      {story.detail}
    </Text>
  ) : null;
}

function Meta({ story }: { story: FrontStory }) {
  return (
    <Text token="small" tone="muted" num>
      {story.meta}
    </Text>
  );
}

/** The first story, in the title's place; one that was a vote has its counts by party. */
export function FrontLeadStory({ lead }: { lead: FrontLead }) {
  const t = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <View testID="front-page-lead" collapsable={false} style={{ gap: 16 }}>
      <Headline story={lead} token={heroTitleSize(lead.headline)} />
      <Detail story={lead} />
      {lead.split ? (
        <Text token="lede" family="serif">
          {lead.split}
        </Text>
      ) : null}
      <Meta story={lead} />
      {lead.totals ? (
        <View style={{ borderTopWidth: 1, borderTopColor: t.colors.text, paddingTop: 8 }}>
          <PartyVoteTable parties={lead.totals.map(({ nv, ...party }) => ({ ...party, notVoting: nv }))} stacked={width < NARROW && fontScale >= STACK_FROM ? true : undefined} />
        </View>
      ) : null}
    </View>
  );
}

/** Up to three more, in three columns when `across`: one or two don't stretch over the rest. */
export function FrontStories({ stories, across }: { stories: FrontStory[]; across: boolean }) {
  const t = useTheme();
  const empty = across ? Array.from({ length: Math.max(0, 3 - stories.length) }) : [];
  // Keyed by layout: Android keeps the old one when only flexDirection changes.
  return (
    <View key={across ? 'across' : 'down'} style={{ flexDirection: across ? 'row' : 'column', alignItems: across ? 'flex-start' : 'stretch', gap: 40 }}>
      {stories.map((story) => (
        <View key={story.href} style={[{ gap: 10, borderTopWidth: 1, borderTopColor: t.colors.text, paddingTop: 20 }, across && { flex: 1 }]}>
          <Headline story={story} token="panel" />
          <Detail story={story} />
          <Meta story={story} />
        </View>
      ))}
      {empty.map((_, i) => (
        <View key={i} style={{ flex: 1 }} />
      ))}
    </View>
  );
}
