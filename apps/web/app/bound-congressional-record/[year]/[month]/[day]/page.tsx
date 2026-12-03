import { notFound } from 'next/navigation';
import { BoundRecordView } from '@/components/browse/details';
import { parseBoundRecordRoute } from '@congress/core/routeParams';

export default async function BoundRecordPage({ params }: { params: Promise<{ year: string; month: string; day: string }> }) {
  const r = parseBoundRecordRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <BoundRecordView key={key} {...props} />;
}
