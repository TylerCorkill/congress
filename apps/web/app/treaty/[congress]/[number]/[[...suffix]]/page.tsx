import { notFound } from 'next/navigation';
import { TreatyView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function TreatyPage({ params }: { params: Promise<{ congress: string; number: string; suffix?: string[] }> }) {
  const p = await params;
  const suffix = p.suffix?.[0];
  if (!validId(p.congress, p.number, ...(p.suffix || [])) || (p.suffix?.length ?? 0) > 1) notFound();
  return <TreatyView key={`${p.congress}-${p.number}-${suffix}`} congress={Number(p.congress)} number={Number(p.number)} suffix={suffix} />;
}
