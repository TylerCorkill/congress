import { notFound } from 'next/navigation';
import { ReportView } from '@/components/browse/details';
import { validId } from '@congress/core/params';

export default async function ReportPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const p = await params;
  const type = p.type.toLowerCase();
  if (!validId(p.congress, p.number) || !/^(hrpt|srpt|erpt)$/.test(type)) notFound();
  return <ReportView key={`${p.congress}-${type}-${p.number}`} congress={Number(p.congress)} type={type as 'hrpt'} number={Number(p.number)} />;
}
