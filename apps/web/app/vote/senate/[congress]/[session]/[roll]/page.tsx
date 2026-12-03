import { notFound } from 'next/navigation';
import { SenateVoteView } from '@/components/views/SenateVoteView';
import { parseSenateVoteRoute } from '@congress/core/routeParams';

// A Senate roll call (senate.gov XML via /api/vote/senate/...); no API twin.
export default async function SenateVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const r = parseSenateVoteRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <SenateVoteView key={key} {...props} />;
}
