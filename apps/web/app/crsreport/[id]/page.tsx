import { notFound } from 'next/navigation';
import { CrsView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function CrsPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await params;
  if (!validId(p.id)) notFound();
  return <CrsView key={p.id} id={p.id} />;
}
