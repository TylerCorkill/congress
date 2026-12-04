import { notFound } from 'next/navigation';
import { TreatyView } from '@/components/browse/details';
import { parseTreatyRoute } from '@congress/core/routeParams';

export default async function TreatyPage({ params }: { params: Promise<{ congress: string; number: string; suffix?: string[] }> }) {
  const r = parseTreatyRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <TreatyView key={key} {...props} />;
}
