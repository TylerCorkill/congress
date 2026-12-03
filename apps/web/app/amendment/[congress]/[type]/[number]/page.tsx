import { notFound } from 'next/navigation';
import { AmendmentView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function AmendmentPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const p = await params;
  if (!validId(p.congress, p.type, p.number) || !/^(hamdt|samdt|suamdt)$/i.test(p.type)) notFound();
  return <AmendmentView key={`${p.congress}-${p.type}-${p.number}`} congress={Number(p.congress)} type={p.type.toLowerCase()} number={p.number} />;
}
