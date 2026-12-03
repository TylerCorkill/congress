import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/browse/BrowseViews';
import { COLLECTION_KEYS } from '@/components/browse/keys';
import { str, type SearchParams } from '@congress/core/params';

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<SearchParams> }) {
  const { key } = await params;
  if (!COLLECTION_KEYS.includes(key)) notFound();
  const sp = await searchParams;
  const flat = Object.fromEntries(Object.keys(sp).map((k) => [k, str(sp, k)]));
  // Remount on filter changes so per-page state (filter text, picked subset) resets.
  return <CollectionView key={`${key}?${new URLSearchParams(flat)}`} colKey={key} params={flat} />;
}
