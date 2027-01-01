import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HearingView } from '@/components/browse/details';
import { parseHearingRoute } from '@congress/core/routeParams';
import { hearingName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }): Promise<Metadata> {
  return titled(parseHearingRoute(await params), hearingName);
}

export default async function HearingPage({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }) {
  const r = parseHearingRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <HearingView key={key} {...props} />;
}
