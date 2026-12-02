'use client';

import { DetailHeader } from '../page';

// Placeholder: Agent B builds this from the SenateVote mock.
export function SenateVoteView({ roll }: { congress: number; session: number; roll: number }) {
  return <DetailHeader eyebrow={`Senate record vote ${roll}`} title="Senate roll call" />;
}
