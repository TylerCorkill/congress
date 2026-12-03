import { notFound } from 'next/navigation';
import { MeetingView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function MeetingPage({ params }: { params: Promise<{ congress: string; chamber: string; id: string }> }) {
  const p = await params;
  const chamber = p.chamber.toLowerCase();
  if (!validId(p.congress, p.id) || !/^(house|senate|joint)$/.test(chamber)) notFound();
  return <MeetingView key={`${p.congress}-${chamber}-${p.id}`} congress={Number(p.congress)} chamber={chamber as 'house'} id={p.id} />;
}
