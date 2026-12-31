'use client';

import { useSenateVote } from '@congress/core/views/senateVote';
import { RecordHero, RecordSection } from '@congress/ui';
import { LegendItems, SourceCard } from '../page';
import { MemberVoteList, SeatGrid, VoteActions, VoteBody, VoteOverview, VotePending } from './votes/parts';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}). The vote, the measure and
// the senators' Bioguide IDs come from useSenateVote (@congress/core/views/senateVote). The
// layout is the House page's (components/browse/details/votes.tsx).
export function SenateVoteView(props: { congress: number; session: number; roll: number }) {
  const v = useSenateVote(props);
  const { number, data, demoKey } = v;

  if (v.status === 'loading' || !data)
    return (
      <VotePending
        number={number}
        loading={v.status === 'loading'}
        error={v.error}
        onRetry={v.q.refetch}
        actions={<VoteActions roll={v.roll} last={v.last} href={v.rollHref} />}
      />
    );

  return (
    <>
      <RecordHero
        number={number}
        title={v.title}
        status={v.statusSentence}
        actions={<VoteActions roll={v.roll} last={v.last} href={v.rollHref} source={data.source} sourceLabel="Open on senate.gov" />}
      />
      <VoteBody>
        <VoteOverview chamber="Senate" split={v.splitSentence} parties={v.parties} facts={v.facts}>
          {/* The seat chart takes this place (CR-8). */}
          <div className="flex flex-col gap-3.5">
            <SeatGrid members={data.members} />
            <LegendItems
              items={[
                { label: 'Yes', color: 'var(--mark)' },
                { label: 'No', color: 'var(--mark)', shape: 'ring' },
                { label: 'Not voting', color: 'var(--border)' },
              ]}
            />
            <p className="m-0 text-small text-muted">Dot color is the senator’s party: Democrat, Republican or Independent.</p>
          </div>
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
    </>
  );
}
