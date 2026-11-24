import { notFound } from 'next/navigation';
import { RecordView } from '@/components/browse/details';

export default async function RecordPage({ params }: { params: Promise<{ volume: string; issue: string }> }) {
  const p = await params;
  if (!/^\d+$/.test(p.volume) || !/^\d+$/.test(p.issue)) notFound();
  return <RecordView key={`${p.volume}-${p.issue}`} volume={Number(p.volume)} issue={Number(p.issue)} />;
}
