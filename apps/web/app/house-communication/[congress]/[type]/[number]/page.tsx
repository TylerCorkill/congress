import { notFound } from 'next/navigation';
import { CommunicationView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function CommunicationPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const p = await params;
  const type = p.type.toLowerCase();
  if (!validId(p.congress, p.number) || !/^(ec|ml|pm|pt)$/.test(type)) notFound();
  return <CommunicationView key={`${p.congress}-${type}-${p.number}`} prefix="house-communication" congress={Number(p.congress)} type={type} number={Number(p.number)} />;
}
