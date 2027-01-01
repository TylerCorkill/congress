import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RecordView } from '@/components/browse/details';
import { parseDailyRecordRoute } from '@congress/core/routeParams';
import { dailyRecordName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ volume: string; issue: string }> }): Promise<Metadata> {
  return titled(parseDailyRecordRoute(await params), dailyRecordName);
}

export default async function RecordPage({ params }: { params: Promise<{ volume: string; issue: string }> }) {
  const r = parseDailyRecordRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <RecordView key={key} {...props} />;
}
