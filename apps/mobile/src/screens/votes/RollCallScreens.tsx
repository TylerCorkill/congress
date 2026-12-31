import { Pressable, View } from 'react-native';
import { safeUrl } from '@congress/core/format';
import { toError } from '@congress/core/fetching';
import { useHouseVote } from '@congress/core/views/houseVote';
import { useSenateVote } from '@congress/core/views/senateVote';
import type { PartyTotals, VoteFact } from '@congress/core/votes';
import { Button, DetailLayout, FactList, Frame, Loading, LoadingRows, Notice, PartyVoteTable, RecordHero, RecordSection, shownFacts, VoteTotals } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox, openExternal } from '~/components/common';
import { LegendItems, ScreenScroll, SourceCard, useOpen } from '../kit';
import { MemberVotes, RollNav, SeatGrid, VoteBreakdown } from './parts';

// The roll-call screens: a Senate vote (/vote/senate/{c}/{s}/{roll}, useSenateVote; the
// web's SenateVoteView) and a House vote (/house-vote/{c}/{s}/{roll}, useHouseVote; the
// web's HouseVoteView). Both are record pages: a title band, how the chamber voted beside
// (under, on a phone) the "By party" and "At a glance" frames, the members, then previous
// and next, the official record and the source. Pull to refresh refetches past the proxy's
// cache. Every word comes from the view-models, so the app and the web agree.

export function SenateVoteScreen(props: { congress: number; session: number; roll: number }) {
  const v = useSenateVote(props);
  const { roll, data, demoKey } = v;
  return (
    <ScreenScroll
      title={v.number}
      band={data && <RecordHero number={v.number} title={v.title} status={v.statusSentence} />}
      onRefresh={() => void v.q.refetch()}
      refreshing={v.q.isFetching && !!v.q.data}
      testID="senate-vote-screen"
    >
      {v.status === 'loading' ? (
        <Loading msg={`Loading Senate roll call ${roll}…`} />
      ) : !data ? (
        <ErrorBox error={v.error} />
      ) : (
        <>
          <VoteOverview chamber="Senate" split={v.splitSentence} parties={v.parties} facts={v.facts}>
            <SeatGrid members={data.members} />
            <SeatLegend />
          </VoteOverview>
          <MemberVotes data={data} title="How senators voted" note={demoKey ? 'Senators link to their member pages with an API key (matching them needs the member list).' : undefined} />
          <VoteEnd roll={roll} last={v.last} href={v.rollHref} source={data.source} sourceLabel="Open on senate.gov" />
          <SourceCard apiPath={v.apiPath} senate framed={false} />
        </>
      )}
    </ScreenScroll>
  );
}

export function HouseVoteScreen(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { roll, vote: v, members } = h;
  return (
    <ScreenScroll
      title={h.number}
      band={v && <RecordHero number={h.number} title={h.title} status={h.statusSentence} />}
      onRefresh={() => void h.q.refetch()}
      refreshing={h.q.isFetching && !!h.q.data}
      testID="house-vote-screen"
    >
      {h.status === 'loading' ? (
        <Loading msg={`Loading roll call ${roll}…`} />
      ) : !v ? (
        <ErrorBox error={h.error} />
      ) : (
        <>
          {/* A Speaker election is a vote for a name, so there is no party table. */}
          <VoteOverview chamber="House" split={h.splitSentence} parties={v.voteQuestion === 'Election of the Speaker' ? [] : h.parties} facts={h.facts} />
          <RecordSection title="How each member voted">
            {members.isLoading ? (
              <LoadingRows label="Loading how members voted" />
            ) : members.data ? (
              <VoteBreakdown data={members.data} summary={false} />
            ) : (
              <Notice urgent title="Member votes can’t be shown" action={<Button onPress={members.refetch}>Try again</Button>}>
                {toError(members.error || 'Member votes unavailable.').message}
              </Notice>
            )}
          </RecordSection>
          <VoteEnd roll={roll} last={h.last} href={h.rollHref} source={v.sourceDataURL} sourceLabel="Clerk XML" />
          <SourceCard apiPath={h.apiPath} framed={false} />
        </>
      )}
    </ScreenScroll>
  );
}

// "How the House voted" (split sentence, totals, then children: the Senate's seats) and the
// two frames, as the web's VoteOverview. With no yes or no votes (a quorum call, a Speaker
// election) there is no such section. The party table is left out when no one voted yes, no
// or present; pass no parties to leave it out.
function VoteOverview({ chamber, split, parties, facts, children }: { chamber: 'House' | 'Senate'; split: string; parties: PartyTotals[]; facts: VoteFact[]; children?: React.ReactNode }) {
  const t = useTheme();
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
      <View style={{ flexDirection: t.step === 'phone' ? 'column' : 'row', alignItems: t.step === 'phone' ? 'stretch' : 'flex-start', gap: 32 }}>
        {frames.map((frame, i) => (
          <View key={i} style={t.step === 'phone' ? undefined : { flex: 1 }}>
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
      <Text style={{ textDecorationLine: 'underline' }}>{text}</Text>
    </Pressable>
  );
}

// The seats' marks; their colors are the parties, named in the line under it.
function SeatLegend() {
  return (
    <View style={{ gap: 6 }}>
      <LegendItems
        items={[
          { label: 'Yes', color: 'var(--mark)' },
          { label: 'No', color: 'var(--mark)', shape: 'ring' },
          { label: 'Not voting', color: 'var(--muted)' },
        ]}
      />
      <Text token="small" tone="muted">
        Dot color is the senator’s party: Democrat, Republican or Independent.
      </Text>
    </View>
  );
}

// The end of the page: previous and next vote, and the official record.
function VoteEnd({ roll, last, href, source, sourceLabel }: { roll: number; last?: number; href: (roll: number) => string; source?: string; sourceLabel: string }) {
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
