import { notFound } from 'next/navigation';
import { MeetingView } from '@/components/browse/details';
import { parseCommitteeMeetingRoute } from '@congress/core/routeParams';

export default async function MeetingPage({ params }: { params: Promise<{ congress: string; chamber: string; id: string }> }) {
  const r = parseCommitteeMeetingRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <MeetingView key={key} {...props} />;
}
