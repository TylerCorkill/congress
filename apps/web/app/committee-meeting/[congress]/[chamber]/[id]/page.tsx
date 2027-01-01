import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MeetingView } from '@/components/browse/details';
import { parseCommitteeMeetingRoute } from '@congress/core/routeParams';
import { meetingName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; chamber: string; id: string }> }): Promise<Metadata> {
  return titled(parseCommitteeMeetingRoute(await params), meetingName);
}

export default async function MeetingPage({ params }: { params: Promise<{ congress: string; chamber: string; id: string }> }) {
  const r = parseCommitteeMeetingRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <MeetingView key={key} {...props} />;
}
