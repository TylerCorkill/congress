import { notFound } from 'next/navigation';
import { CrsView } from '@/components/browse/details';
import { parseCrsReportRoute } from '@congress/core/routeParams';

export default async function CrsPage({ params }: { params: Promise<{ id: string }> }) {
  const r = parseCrsReportRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CrsView key={key} {...props} />;
}
