'use client';

import { useSenateVote } from '@congress/core/views/senateVote';
import { RecordHero, RecordSection } from '@congress/ui';
import { SeatChart } from '../charts/seats';
import { useLandFocus } from '../keepFocus';
import { SourceCard } from '../page';
import { KeptRecord } from '../refreshFailed';
import { MemberVoteList, VoteActions, VoteBody, VoteOverview, VotePending } from './votes/parts';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}). The vote, the measure and
// the senators' Bioguide IDs come from useSenateVote (@congress/core/views/senateVote). The
// layout is the House page's (components/browse/details/votes.tsx).
export function SenateVoteView(props: { congress: number; session: number; roll: number }) {
  const v = useSenateVote(props);
  const { number, data, demoKey } = v;
  // "Try again" goes with the page it was on.
  const land = useLandFocus(v.status === 'loading');

  if (v.status === 'loading' || !data)
    return (
      <VotePending
        number={number}
        loading={v.status === 'loading'}
        error={v.error}
        onRetry={land(() => void v.q.refetch())}
        actions={<VoteActions roll={v.roll} last={v.last} href={v.rollHref} />}
      />
    );

  return (
    <KeptRecord error={v.q.error} onRetry={v.q.refetch}>
      <RecordHero
        number={number}
        title={v.title}
        status={v.statusSentence}
        actions={<VoteActions roll={v.roll} last={v.last} href={v.rollHref} source={data.source} sourceLabel="Open on senate.gov" />}
      />
      <VoteBody>
        <VoteOverview chamber="Senate" split={v.splitSentence} parties={v.parties} facts={v.facts}>
          <SeatChart members={data.members} />
        </VoteOverview>
        <RecordSection title="How each member voted">
          <MemberVoteList
            key={v.apiPath}
            members={data.members}
            note={demoKey ? 'Senators link to their member pages with an API key (matching them needs the member list).' : undefined}
          />
        </RecordSection>
        <SourceCard apiPath={v.apiPath} senate />
      </VoteBody>
    </KeptRecord>
  );
}
