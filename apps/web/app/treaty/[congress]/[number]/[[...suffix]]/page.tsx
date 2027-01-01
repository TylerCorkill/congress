import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TreatyView } from '@/components/browse/details';
import { parseTreatyRoute } from '@congress/core/routeParams';
import { treatyName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; number: string; suffix?: string[] }> }): Promise<Metadata> {
  return titled(parseTreatyRoute(await params), treatyName);
}

export default async function TreatyPage({ params }: { params: Promise<{ congress: string; number: string; suffix?: string[] }> }) {
  const r = parseTreatyRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <TreatyView key={key} {...props} />;
}
