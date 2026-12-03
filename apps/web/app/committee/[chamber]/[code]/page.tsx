import { notFound } from 'next/navigation';
import { CommitteeView } from '@/components/browse/details';
import { validId, num, str, type SearchParams } from '@congress/core/params';

export default async function CommitteePage({ params, searchParams }: { params: Promise<{ chamber: string; code: string }>; searchParams: Promise<SearchParams> }) {
  const p = await params;
  const sp = await searchParams;
  const chamber = p.chamber.toLowerCase();
  if (!validId(p.code) || !/^(house|senate|joint)$/.test(chamber)) notFound();
  return <CommitteeView key={`${chamber}-${p.code}`} chamber={chamber as 'house'} code={p.code} tab={str(sp, 'tab')} offset={num(sp, 'offset')} />;
}
