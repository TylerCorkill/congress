import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MemberView } from '@/components/views/MemberView';
import type { SearchParams } from '@congress/core/params';
import { parseMemberRoute } from '@congress/core/routeParams';
import { memberName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return titled(parseMemberRoute(await params, {}), (r) => memberName(r.id));
}

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseMemberRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <MemberView key={key} {...props} />;
}
