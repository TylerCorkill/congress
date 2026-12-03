import { notFound } from 'next/navigation';
import { BillView } from '@/components/views/BillView';
import { isBillType } from '@congress/core/format';

export default async function BillPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const p = await params;
  const congress = Number(p.congress);
  const number = Number(p.number);
  const type = p.type.toLowerCase();
  if (!Number.isInteger(congress) || !Number.isInteger(number) || !isBillType(type)) notFound();
  return <BillView key={`${congress}-${type}-${number}`} congress={congress} type={type} number={number} />;
}
