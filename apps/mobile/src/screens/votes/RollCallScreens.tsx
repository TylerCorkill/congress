import { Pressable, View } from 'react-native';
import { safeUrl } from '@congress/core/format';
import { toError } from '@congress/core/fetching';
import { useHouseVote } from '@congress/core/views/houseVote';
import { useSenateVote } from '@congress/core/views/senateVote';
import { clerkVoteHref, hasHouseVotes } from '@congress/core/routes';
import { OFFICIAL_ROLL_CALL } from '@congress/core/views/billWords';
import type { PartyTotals, VoteFact } from '@congress/core/votes';
import { Button, DetailLayout, FactList, Frame, LoadingRows, Notice, PartyVoteTable, RecordHero, RecordSection, shownFacts, VoteTotals } from '@congress/ui';
import { Text, useLargeText, useTheme } from '@congress/ui/native';
import { SeatChart } from '~/charts';
import { openExternal } from '~/components/common';
import { ScreenScroll, SourceCard, useOpen } from '../kit';
import { MemberVoteList, RollNav } from './parts';
import { KeptRecord, RefreshNotice } from '../refreshFailed';

// The roll-call screens: a Senate vote (/vote/senate/{c}/{s}/{roll}, useSenateVote; the
// web's SenateVoteView) and a House vote (/house-vote/{c}/{s}/{roll}, useHouseVote; the
// web's HouseVoteView). Both are record pages: a title band, how the chamber voted beside
// (under, on a phone) the "By party" and "At a glance" frames, the members, then previous
// and next, the official record and the source. Pull to refresh refetches past the proxy's
// cache. Every word comes from the view-models, so the app and the web agree. While a vote
// loads, or when it can't be shown, the band is already there, titled with the number.

// The House votes the source has start with the 115th Congress (the web says the same).
const NO_HOUSE_VOTES = 'The congress.gov API has House roll calls from the 115th Congress (2017) on.';

export function SenateVoteScreen(props: { congress: number; session: number; roll: number }) {
  const v = useSenateVote(props);
  const { roll, data, demoKey } = v;
  return (
    <KeptRecord error={data ? v.q.error : undefined} onRetry={() => void v.q.refetch()}>
      <ScreenScroll
        title={v.number}
        band={data ? <RecordHero number={v.number} title={v.title} status={v.statusSentence} /> : <RecordHero title={v.number} />}
        onRefresh={() => void v.q.refetch()}
        refreshing={v.q.isFetching && !!v.q.data}
        testID="senate-vote-screen"
      >
        <VoteBody>
          {!data ? (
            <VotePending number={v.number} loading={v.status === 'loading'} error={v.error} onRetry={() => void v.q.refetch()} roll={roll} last={v.last} href={v.rollHref} />
          ) : (
            <>
              <VoteOverview chamber="Senate" split={v.splitSentence} parties={v.parties} facts={v.facts}>
                <SeatChart members={data.members} />
              </VoteOverview>
              <RecordSection title="How each member voted">
                {/* Keyed: another roll call starts with a fresh search, choice and grouping. */}
                <MemberVoteList key={`${props.congress}/${props.session}/${roll}`} members={data.members} note={demoKey ? 'Senators link to their member pages with an API key (matching them needs the member list).' : undefined} />
              </RecordSection>
              <VoteEnd roll={roll} last={v.last} href={v.rollHref} source={data.source} sourceLabel="Open on senate.gov" />
              <SourceCard apiPath={v.apiPath} senate framed={false} />
            </>
          )}
        </VoteBody>
      </ScreenScroll>
    </KeptRecord>
  );
}

export function HouseVoteScreen(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { roll, vote: v, members } = h;
  const none = !hasHouseVotes(props.congress);
  return (
    <KeptRecord error={v ? h.q.error : undefined} onRetry={() => void h.q.refetch()}>
      <ScreenScroll
        title={h.number}
        band={v ? <RecordHero number={h.number} title={h.title} status={h.statusSentence} /> : <RecordHero title={h.number} />}
        onRefresh={() => void h.q.refetch()}
        refreshing={h.q.isFetching && !!h.q.data}
        testID="house-vote-screen"
      >
        <VoteBody>
          {!v ? (
            <VotePending number={h.number} loading={h.status === 'loading'} error={none ? NO_HOUSE_VOTES : h.error} onRetry={none ? undefined : () => void h.q.refetch()} roll={roll} last={h.last} href={h.rollHref} source={none ? clerkVoteHref(props.congress, props.session, roll) : undefined} sourceLabel={OFFICIAL_ROLL_CALL} />
          ) : (
            <>
              {/* A Speaker election is a vote for a name, so there is no party table. */}
              <VoteOverview chamber="House" split={h.splitSentence} parties={v.voteQuestion === 'Election of the Speaker' ? [] : h.parties} facts={h.facts}>
                {/* The member list below reports loading and errors. */}
                {members.data ? <SeatChart members={members.data.members} /> : null}
              </VoteOverview>
              <RecordSection title="How each member voted">
                {members.isLoading ? (
                  <LoadingRows label="Loading how members voted" />
                ) : members.data ? (
                  // Keyed: another roll call starts with a fresh search, choice and grouping.
                  <MemberVoteList key={`${props.congress}/${props.session}/${roll}`} members={members.data.members} />
                ) : (
                  <Notice urgent title="Member votes can’t be shown" action={<Button onPress={() => void members.refetch()}>Try again</Button>}>
                    {toError(members.error || 'Member votes unavailable.').message}
                  </Notice>
                )}
              </RecordSection>
              <VoteEnd roll={roll} last={h.last} href={h.rollHref} source={v.sourceDataURL} sourceLabel="Clerk XML" />
              <SourceCard apiPath={h.apiPath} framed={false} />
            </>
          )}
        </VoteBody>
      </ScreenScroll>
    </KeptRecord>
  );
}

// The web's VoteBody (the member screen uses it too), in points: how far the first thing under the band starts, and the gap
// between the sections, on a phone, a tablet and a wide one.
const UNDER_BAND = { phone: 36, tablet: 48, desktop: 58 };
const BETWEEN = { phone: 46, tablet: 52, desktop: 60 };

export function VoteBody({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  // ScreenScroll has padded by 16 (24 when wide) already.
  return (
    <View testID="vote-body" style={{ gap: BETWEEN[t.step], paddingTop: UNDER_BAND[t.step] - (t.wide ? 24 : 16) }}>
      <RefreshNotice />
      {children}
    </View>
  );
}

// Under the band while the vote loads, or in its place when it can't be shown. A failed vote
// keeps previous and next, so it isn't a dead end. No onRetry: trying again wouldn't help.
function VotePending({ number, loading, error, onRetry, roll, last, href, source, sourceLabel }: { number: string; loading: boolean; error: unknown; onRetry?: () => void; roll: number; last?: number; href: (roll: number) => string; source?: string; sourceLabel?: string }) {
  if (loading) return <LoadingRows label={`Loading ${number}`} />;
  return (
    <>
      <Notice urgent title="This vote can’t be shown" action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
        {toError(error).message}
      </Notice>
      <VoteEnd roll={roll} last={last} href={href} source={source} sourceLabel={sourceLabel} />
    </>
  );
}

// "How the House voted" (split sentence, totals, then children: the seat chart) and the
// two frames, as the web's VoteOverview. With no yes or no votes (a quorum call, a Speaker
// election) there is no such section. The party table is left out when no one voted yes, no
// or present; pass no parties to leave it out.
function VoteOverview({ chamber, split, parties, facts, children }: { chamber: 'House' | 'Senate'; split: string; parties: PartyTotals[]; facts: VoteFact[]; children?: React.ReactNode }) {
  const { step } = useTheme();
  const stacked = useLargeText() || step === 'phone';
  const yes = parties.reduce((n, p) => n + p.yes, 0);
  const no = parties.reduce((n, p) => n + p.no, 0);
  const shown = shownFacts(facts.map(({ label, text, href }) => ({ label, value: href ? <FactLink label={label} text={text} href={href} /> : text })));
  const frames = [
    parties.some((p) => p.yes || p.no || p.present) && (
      <Frame key="party" title="By party">
        <PartyVoteTable parties={parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />
      </Frame>
    ),
    shown.length > 0 && (
      <Frame key="facts" title="At a glance">
        <FactList facts={shown} />
      </Frame>
    ),
  ].filter(Boolean);
  if (!yes && !no)
    return (
      <View testID="vote-frames" style={{ flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'stretch' : 'flex-start', gap: 32 }}>
        {frames.map((frame, i) => (
          <View key={i} style={stacked ? undefined : { flex: 1 }}>
            {frame}
          </View>
        ))}
      </View>
    );
  return (
    <DetailLayout aside={frames}>
      <RecordSection title={`How the ${chamber} voted`}>
        {split ? (
          <Text token="standfirst" family="serif">
            {split}
          </Text>
        ) : null}
        <VoteTotals yes={yes} no={no} />
        {children}
      </RecordSection>
    </DetailLayout>
  );
}

// A fact that is another record: underlined, 44pt to tap without spreading the row. The
// measure voted on (bill, nomination or treaty) is `measure-link`.
function FactLink({ label, text, href }: { label: string; text: string; href: string }) {
  const open = useOpen();
  return (
    <Pressable accessibilityRole="link" onPress={() => open(href)} hitSlop={10} testID={['Bill', 'Nomination', 'Treaty'].includes(label) ? 'measure-link' : undefined}>
      <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );
}

// The end of the page: previous and next vote, and the official record.
function VoteEnd({ roll, last, href, source, sourceLabel }: { roll: number; last?: number; href: (roll: number) => string; source?: string; sourceLabel?: string }) {
  const url = safeUrl(source);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
      <RollNav roll={roll} last={last} href={href} />
      {url ? (
        <Button onPress={() => openExternal(url)} accessibilityHint="Opens in the browser">
          {sourceLabel}
        </Button>
      ) : null}
    </View>
  );
}
