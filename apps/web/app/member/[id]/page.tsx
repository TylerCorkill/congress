import { notFound } from 'next/navigation';
import { MemberView } from '@/components/views/MemberView';
import { num, str, validId, type SearchParams } from '@congress/core/params';

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!validId(id)) notFound();
  return <MemberView key={id} id={id.toUpperCase()} tab={str(sp, 'tab') === 'cosponsored' ? 'cosponsored' : 'sponsored'} offset={num(sp, 'offset')} fp={num(sp, 'fp')} />;
}
