import { notFound } from 'next/navigation';
import { SenateVoteView } from '@/components/views/SenateVoteView';

// A Senate roll call (senate.gov XML via /api/vote/senate/...); no API twin.
export default async function SenateVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const p = await params;
  if (!/^\d+$/.test(p.congress) || !/^[123]$/.test(p.session) || !/^\d+$/.test(p.roll)) notFound();
  return <SenateVoteView key={`${p.congress}-${p.session}-${p.roll}`} congress={Number(p.congress)} session={Number(p.session)} roll={Number(p.roll)} />;
}
