import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SenateVoteView } from '@/components/views/SenateVoteView';
import { parseSenateVoteRoute } from '@congress/core/routeParams';
import { rollCallName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }): Promise<Metadata> {
  return titled(parseSenateVoteRoute(await params), (r) => rollCallName('Senate', r));
}

// A Senate roll call (senate.gov XML via /api/vote/senate/...); no API twin.
export default async function SenateVotePage({ params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  const r = parseSenateVoteRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <SenateVoteView key={key} {...props} />;
}
