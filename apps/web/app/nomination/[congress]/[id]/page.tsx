import { notFound } from 'next/navigation';
import { NominationView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function NominationPage({ params }: { params: Promise<{ congress: string; id: string }> }) {
  const p = await params;
  if (!validId(p.congress, p.id)) notFound();
  return <NominationView key={`${p.congress}-${p.id}`} congress={Number(p.congress)} id={p.id} />;
}
