import { notFound } from 'next/navigation';
import { HearingView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function HearingPage({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }) {
  const p = await params;
  const chamber = p.chamber.toLowerCase();
  if (!validId(p.congress, p.jacket) || !/^(house|senate|joint)$/.test(chamber)) notFound();
  return <HearingView key={`${p.congress}-${chamber}-${p.jacket}`} congress={Number(p.congress)} chamber={chamber as 'house'} jacket={Number(p.jacket)} />;
}
