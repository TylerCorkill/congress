import { notFound } from 'next/navigation';
import { HearingView } from '@/components/browse/details';
import { parseHearingRoute } from '@congress/core/routeParams';

export default async function HearingPage({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }) {
  const r = parseHearingRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <HearingView key={key} {...props} />;
}
