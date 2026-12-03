import { notFound } from 'next/navigation';
import { RecordView } from '@/components/browse/details';
import { parseDailyRecordRoute } from '@congress/core/routeParams';

export default async function RecordPage({ params }: { params: Promise<{ volume: string; issue: string }> }) {
  const r = parseDailyRecordRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <RecordView key={key} {...props} />;
}
