'use client';

import { useHouseVote } from '@congress/core/views/houseVote';
import { toError } from '@congress/core/fetching';
import { clerkVoteHref, hasHouseVotes } from '@congress/core/routes';
import { OFFICIAL_ROLL_CALL } from '@congress/core/views/billWords';
import { Button, LoadingRows, Notice, RecordHero, RecordSection } from '@congress/ui';
import { SeatChart } from '../../charts/seats';
import { SourceCard } from '../../page';
import { MemberVoteList, VoteActions, VoteBody, VoteOverview, VotePending } from '../../views/votes/parts';
import { Held, useLandFocus } from '../../keepFocus';
import { KeptRecord } from '../../refreshFailed';

// Votes section detail pages: House roll calls (Senate roll calls: components/views/SenateVoteView.tsx).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const NO_HOUSE_VOTES = 'The congress.gov API has House roll calls from the 115th Congress (2017) on.';

export function HouseVoteView(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { number, vote: v, members } = h;
  // "Try again" goes with the page it was on.
  const land = useLandFocus(h.status === 'loading');

  if (h.status === 'loading' || !v) {
    // The source has no House votes before the 115th Congress.
    const none = !hasHouseVotes(props.congress);
    return (
      <VotePending
        number={number}
        loading={h.status === 'loading'}
        error={none ? NO_HOUSE_VOTES : h.error}
        onRetry={none ? undefined : land(() => void h.q.refetch())}
        actions={<VoteActions roll={h.roll} last={h.last} href={h.rollHref} source={none ? clerkVoteHref(props.congress, props.session, h.roll) : undefined} sourceLabel={OFFICIAL_ROLL_CALL} />}
      />
    );
  }

  return (
    <KeptRecord error={h.q.error} onRetry={h.q.refetch}>
      <RecordHero
        number={number}
        title={h.title}
        status={h.statusSentence}
        actions={<VoteActions roll={h.roll} last={h.last} href={h.rollHref} source={v.sourceDataURL} sourceLabel="Clerk XML" />}
      />
      <VoteBody>
        {/* A Speaker election is a vote for a name, so there is no party table. */}
        <VoteOverview chamber="House" split={h.splitSentence} parties={v.voteQuestion === 'Election of the Speaker' ? [] : h.parties} facts={h.facts}>
          {/* The member panel below reports loading and errors. */}
          {members.data && <SeatChart members={members.data.members} />}
        </VoteOverview>
        <RecordSection title="How each member voted">
          <Held>
            {(keep) =>
              members.isLoading ? (
                <LoadingRows label="Loading how members voted" />
              ) : members.data ? (
                <MemberVoteList key={h.apiPath} members={members.data.members} />
              ) : (
                <Notice urgent title="Member votes can’t be shown" action={<Button onPress={keep(() => void members.refetch())}>Try again</Button>}>
                  {toError(members.error || 'Member votes unavailable.').message}
                </Notice>
              )
            }
          </Held>
        </RecordSection>
        <SourceCard apiPath={h.apiPath} />
      </VoteBody>
    </KeptRecord>
  );
}
