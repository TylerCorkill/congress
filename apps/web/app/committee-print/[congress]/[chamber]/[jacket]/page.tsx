import { notFound } from 'next/navigation';
import { PrintView } from '@/components/browse/details';
import { parseCommitteePrintRoute } from '@congress/core/routeParams';

export default async function PrintPage({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }) {
  const r = parseCommitteePrintRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <PrintView key={key} {...props} />;
}
