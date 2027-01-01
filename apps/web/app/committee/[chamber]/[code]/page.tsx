import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CommitteeView } from '@/components/browse/details';
import type { SearchParams } from '@congress/core/params';
import { parseCommitteeRoute } from '@congress/core/routeParams';
import { committeeName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ chamber: string; code: string }> }): Promise<Metadata> {
  return titled(parseCommitteeRoute(await params, {}), committeeName);
}

export default async function CommitteePage({ params, searchParams }: { params: Promise<{ chamber: string; code: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseCommitteeRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <CommitteeView key={key} {...props} />;
}
