import { notFound } from 'next/navigation';
import { HouseVoteView } from '@/components/browse/details';

export default async function HouseVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const p = await params;
  if (!/^\d+$/.test(p.congress) || !/^[12]$/.test(p.session) || !/^\d+$/.test(p.roll)) notFound();
  return <HouseVoteView key={`${p.congress}-${p.session}-${p.roll}`} congress={Number(p.congress)} session={Number(p.session) as 1 | 2} roll={Number(p.roll)} />;
}
