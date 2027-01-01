import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CommunicationView } from '@/components/browse/details';
import { parseCommunicationRoute } from '@congress/core/routeParams';
import { communicationName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; type: string; number: string }> }): Promise<Metadata> {
  return titled(parseCommunicationRoute('senate-communication', await params), communicationName);
}

export default async function CommunicationPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseCommunicationRoute('senate-communication', await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CommunicationView key={key} {...props} />;
}
