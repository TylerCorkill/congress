import { notFound } from 'next/navigation';
import { MemberView } from '@/components/views/MemberView';
import type { SearchParams } from '@congress/core/params';
import { parseMemberRoute } from '@congress/core/routeParams';

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseMemberRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <MemberView key={key} {...props} />;
}
