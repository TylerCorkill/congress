import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CrsView } from '@/components/browse/details';
import { parseCrsReportRoute } from '@congress/core/routeParams';
import { crsName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return titled(parseCrsReportRoute(await params), crsName);
}

export default async function CrsPage({ params }: { params: Promise<{ id: string }> }) {
  const r = parseCrsReportRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CrsView key={key} {...props} />;
}
