'use client';

import { useHouseVote } from '@congress/core/views/houseVote';
import { toError } from '@congress/core/fetching';
import { Button, LoadingRows, Notice, RecordHero, RecordSection } from '@congress/ui';
import { SeatChart } from '../../charts/seats';
import { SourceCard } from '../../page';
import { MemberVoteList, VoteActions, VoteBody, VoteOverview, VotePending } from '../../views/votes/parts';

// Votes section detail pages: House roll calls (Senate roll calls: components/views/SenateVoteView.tsx).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const NO_HOUSE_VOTES = 'The congress.gov API has House roll calls from the 115th Congress (2017) on.';

export function HouseVoteView(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { number, vote: v, members } = h;

  if (h.status === 'loading' || !v) {
    // The source has no House votes before the 115th Congress.
    const none = props.congress < 115;
    return (
      <VotePending
        number={number}
        loading={h.status === 'loading'}
        error={none ? NO_HOUSE_VOTES : h.error}
        onRetry={none ? undefined : h.q.refetch}
        actions={<VoteActions roll={h.roll} last={h.last} href={h.rollHref} />}
      />
    );
  }

  return (
    <>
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
          {members.isLoading ? (
            <LoadingRows label="Loading how members voted" />
          ) : members.data ? (
            <MemberVoteList key={h.apiPath} members={members.data.members} />
          ) : (
            <Notice urgent title="Member votes can’t be shown" action={<Button onPress={members.refetch}>Try again</Button>}>
              {toError(members.error || 'Member votes unavailable.').message}
            </Notice>
          )}
        </RecordSection>
        <SourceCard apiPath={h.apiPath} />
      </VoteBody>
    </>
  );
}
