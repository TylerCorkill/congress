import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NominationView } from '@/components/browse/details';
import { parseNominationRoute } from '@congress/core/routeParams';
import { nominationName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; id: string }> }): Promise<Metadata> {
  return titled(parseNominationRoute(await params), nominationName);
}

export default async function NominationPage({ params }: { params: Promise<{ congress: string; id: string }> }) {
  const r = parseNominationRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <NominationView key={key} {...props} />;
}
