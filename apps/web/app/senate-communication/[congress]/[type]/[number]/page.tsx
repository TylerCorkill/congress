import { notFound } from 'next/navigation';
import { CommunicationView } from '@/components/browse/details';
import { parseCommunicationRoute } from '@congress/core/routeParams';

export default async function CommunicationPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseCommunicationRoute('senate-communication', await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CommunicationView key={key} {...props} />;
}
