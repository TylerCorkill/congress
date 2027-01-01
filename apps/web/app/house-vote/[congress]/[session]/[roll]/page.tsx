import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HouseVoteView } from '@/components/browse/details';
import { parseHouseVoteRoute } from '@congress/core/routeParams';
import { rollCallName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }): Promise<Metadata> {
  return titled(parseHouseVoteRoute(await params), (r) => rollCallName('House', r));
}

export default async function HouseVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const r = parseHouseVoteRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <HouseVoteView key={key} {...props} />;
}
