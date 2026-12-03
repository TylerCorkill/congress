import { notFound } from 'next/navigation';
import { CommitteeView } from '@/components/browse/details';
import type { SearchParams } from '@congress/core/params';
import { parseCommitteeRoute } from '@congress/core/routeParams';

export default async function CommitteePage({ params, searchParams }: { params: Promise<{ chamber: string; code: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseCommitteeRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CommitteeView key={key} {...props} />;
}
