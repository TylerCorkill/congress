import { notFound } from 'next/navigation';
import { ReportView } from '@/components/browse/details';
import { parseCommitteeReportRoute } from '@congress/core/routeParams';

export default async function ReportPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseCommitteeReportRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <ReportView key={key} {...props} />;
}
