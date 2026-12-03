import { notFound } from 'next/navigation';
import { RequirementView } from '@/components/browse/details';
import { num, type SearchParams } from '@congress/core/params';

export default async function RequirementPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<SearchParams> }) {
  const p = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(p.number)) notFound();
  return <RequirementView key={p.number} number={Number(p.number)} offset={num(sp, 'offset')} />;
}
