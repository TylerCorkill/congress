import { notFound } from 'next/navigation';
import { BoundRecordView } from '@/components/browse/details';

export default async function BoundRecordPage({ params }: { params: Promise<{ year: string; month: string; day: string }> }) {
  const p = await params;
  if (![p.year, p.month, p.day].every((x) => /^\d+$/.test(x))) notFound();
  return <BoundRecordView key={`${p.year}-${p.month}-${p.day}`} year={Number(p.year)} month={Number(p.month)} day={Number(p.day)} />;
}
