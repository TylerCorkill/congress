import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/browse/BrowseViews';
import type { SearchParams } from '@congress/core/params';
import { parseCollectionRoute } from '@congress/core/routeParams';

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseCollectionRoute(await params, await searchParams);
  if (!r) notFound();
  // Remount on filter changes so per-page state (filter text, picked subset) resets.
  return <CollectionView key={r.key} colKey={r.colKey} params={r.params} />;
}
