import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReportView } from '@/components/browse/details';
import { parseCommitteeReportRoute } from '@congress/core/routeParams';
import { reportName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; type: string; number: string }> }): Promise<Metadata> {
  return titled(parseCommitteeReportRoute(await params), reportName);
}

export default async function ReportPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseCommitteeReportRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <ReportView key={key} {...props} />;
}
