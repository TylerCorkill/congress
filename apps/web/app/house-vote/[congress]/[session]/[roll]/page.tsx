import { notFound } from 'next/navigation';
import { HouseVoteView } from '@/components/browse/details';
import { parseHouseVoteRoute } from '@congress/core/routeParams';

export default async function HouseVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const r = parseHouseVoteRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <HouseVoteView key={key} {...props} />;
}
