import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BoundRecordView } from '@/components/browse/details';
import { parseBoundRecordRoute } from '@congress/core/routeParams';
import { boundRecordName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ year: string; month: string; day: string }> }): Promise<Metadata> {
  return titled(parseBoundRecordRoute(await params), boundRecordName);
}

export default async function BoundRecordPage({ params }: { params: Promise<{ year: string; month: string; day: string }> }) {
  const r = parseBoundRecordRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <BoundRecordView key={key} {...props} />;
}
