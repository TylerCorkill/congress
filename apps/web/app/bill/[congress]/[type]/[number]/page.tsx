import { notFound } from 'next/navigation';
import { BillView } from '@/components/views/BillView';
import { parseBillRoute } from '@congress/core/routeParams';

export default async function BillPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseBillRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <BillView key={key} {...props} />;
}
