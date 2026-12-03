import { notFound } from 'next/navigation';
import { NominationView } from '@/components/browse/details';
import { parseNominationRoute } from '@congress/core/routeParams';

export default async function NominationPage({ params }: { params: Promise<{ congress: string; id: string }> }) {
  const r = parseNominationRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <NominationView key={key} {...props} />;
}
