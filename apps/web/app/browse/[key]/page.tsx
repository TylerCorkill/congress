import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/browse/BrowseViews';
import type { SearchParams } from '@congress/core/params';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { COLLECTION_NAMES } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  return titled(parseCollectionRoute(await params, {}), (r) => COLLECTION_NAMES[r.colKey]);
}

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseCollectionRoute(await params, await searchParams);
  if (!r) notFound();
  // Keyed by the collection alone: a filter or a page change keeps the view, so the rows stay
  // (dimmed) and focus stays on the control that was used.
  return <CollectionView key={r.colKey} colKey={r.colKey} params={r.params} />;
}
